export {}

console.log("Tab Grouper background script loaded! - Version 1.0")

// Track tab creation times
const tabCreationTimes = new Map<number, number>()

// Listen for new tabs to record their creation time
chrome.tabs.onCreated.addListener((tab) => {
  if (tab.id) {
    tabCreationTimes.set(tab.id, Date.now())
    console.log(`Tab ${tab.id} created at ${new Date(Date.now()).toLocaleString()}`)
  }
})

// Clean up when tabs are removed
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabCreationTimes.has(tabId)) {
    tabCreationTimes.delete(tabId)
    console.log(`Cleaned up tracking for tab ${tabId}`)
  }
})

// Listen for messages from the popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log("Background received message:", message)
  
  if (message.type === "GROUP_TABS") {
    console.log("GROUP_TABS message received, starting grouping...")
    groupTabsByDomain()
      .then(() => {
        console.log("Grouping completed successfully")
        sendResponse({ success: true })
      })
      .catch((error) => {
        console.error("Grouping failed:", error)
        sendResponse({ success: false, error: error.message })
      })
    return true
  }
  
  if (message.type === "GET_OLD_TABS") {
    getOldTabs()
      .then((oldTabs) => {
        sendResponse({ success: true, oldTabs })
      })
      .catch((error) => {
        sendResponse({ success: false, error: error.message })
      })
    return true
  }
  
  if (message.type === "GET_TAB_STATS") {
    const stats = {
      tabCreationTimes: Array.from(tabCreationTimes.entries())
    }
    sendResponse({ success: true, stats })
    return true
  }
  
  if (message.type === "EXPORT_GROUPS") {
    exportGroups()
      .then(() => {
        sendResponse({ success: true })
      })
      .catch((error) => {
        console.error("Export failed:", error)
        sendResponse({ success: false, error: error.message })
      })
    return true
  }
  
  if (message.type === "IMPORT_GROUPS") {
    importGroups(message.data)
      .then(() => {
        sendResponse({ success: true })
      })
      .catch((error) => {
        console.error("Import failed:", error)
        sendResponse({ success: false, error: error.message })
      })
    return true
  }
  
  sendResponse({ success: false, error: "Unknown message type" })
  return true
})

// Listen for keyboard shortcuts
chrome.commands.onCommand.addListener((command) => {
  console.log("Keyboard shortcut received:", command)
  if (command === "group-tabs") {
    console.log("Grouping tabs via keyboard shortcut")
    groupTabsByDomain()
  }
})

async function groupTabsByDomain() {
  console.log("Starting tab grouping...")
  
  try {
    // Get all tabs in the current window
    const tabs = await chrome.tabs.query({ currentWindow: true })
    console.log(`Found ${tabs.length} tabs`)
    
    if (tabs.length === 0) {
      console.log("No tabs found")
      return
    }
    
    const domainGroups = new Map<string, chrome.tabs.Tab[]>()

    tabs.forEach(tab => {
      if (!tab.url) {
        console.log(`Tab ${tab.id} has no URL, skipping`)
        return
      }
      const domain = getDomainFromUrl(tab.url)
      if (!domain) {
        console.log(`Could not extract domain from: ${tab.url}`)
        return
      }

      console.log(`Tab ${tab.id} belongs to domain: ${domain}`)

      if (!domainGroups.has(domain)) {
        domainGroups.set(domain, [])
      }
      domainGroups.get(domain)!.push(tab)
    })

    console.log(`Found ${domainGroups.size} unique domains`)

    let groupsCreated = 0
    
    for (const [domain, domainTabs] of domainGroups) {
      if (domainTabs.length < 2) {
        console.log(`Skipping ${domain} - only ${domainTabs.length} tab(s)`)
        continue
      }

      console.log(`Creating group for ${domain} with ${domainTabs.length} tabs`)

      const tabIds = domainTabs
        .map(t => t.id!)
        .filter(id => id !== undefined)

      if (tabIds.length === 0) continue

      // Create the tab group
      const groupId = await chrome.tabs.group({ tabIds })
      console.log(`Created group ${groupId}`)

      // Customize the group with a title and color
      await chrome.tabGroups.update(groupId, {
        title: domain,
        color: getColorForDomain(domain)
      })
      
      groupsCreated++
    }

    console.log(`Successfully created ${groupsCreated} tab groups`)
    
    if (groupsCreated === 0) {
      console.log("No groups created. Make sure you have at least 2 tabs from the same domain.")
    }
    
  } catch (error) {
    console.error("Error in groupTabsByDomain:", error)
    throw error
  }
}

async function exportGroups() {
  try {
    const currentWindow = await chrome.windows.getCurrent()
    const groups = await chrome.tabGroups.query({ windowId: currentWindow.id })
    const tabs = await chrome.tabs.query({ currentWindow: true })
    
    const exportData = {
      exportDate: new Date().toISOString(),
      version: "1.0",
      groups: groups.map(group => ({
        id: group.id,
        title: group.title,
        color: group.color,
        collapsed: group.collapsed,
        tabs: tabs
          .filter(tab => tab.groupId === group.id)
          .map(tab => ({
            url: tab.url,
            title: tab.title,
            pinned: tab.pinned
          }))
      })),
      ungroupedTabs: tabs
        .filter(tab => tab.groupId === -1)
        .map(tab => ({
          url: tab.url,
          title: tab.title,
          pinned: tab.pinned
        }))
    }
    
    const data = JSON.stringify(exportData, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    
    await chrome.downloads.download({ 
      url, 
      filename: `tab-groups-${Date.now()}.json`,
      saveAs: true
    })
    
    console.log("Groups exported successfully")
  } catch (error) {
    console.error("Error exporting groups:", error)
    throw error
  }
}

async function importGroups(fileData: any) {
  try {
    const importData = typeof fileData === 'string' ? JSON.parse(fileData) : fileData
    console.log("Importing groups from:", importData.exportDate)
    
    const currentWindow = await chrome.windows.getCurrent()
    
    if (importData.ungroupedTabs && importData.ungroupedTabs.length > 0) {
      for (const tab of importData.ungroupedTabs) {
        if (tab.url) {
          await chrome.tabs.create({
            url: tab.url,
            pinned: tab.pinned || false,
            windowId: currentWindow.id
          })
        }
      }
    }
    
    for (const group of importData.groups) {
      const tabIds = []
      
      for (const tab of group.tabs) {
        if (tab.url) {
          const newTab = await chrome.tabs.create({
            url: tab.url,
            pinned: tab.pinned || false,
            windowId: currentWindow.id,
            active: false
          })
          tabIds.push(newTab.id)
        }
      }
      
      if (tabIds.length > 0) {
        const groupId = await chrome.tabs.group({ tabIds })
        await chrome.tabGroups.update(groupId, {
          title: group.title,
          color: group.color,
          collapsed: group.collapsed || false
        })
      }
    }
    
    console.log(`Imported ${importData.groups.length} groups and ${importData.ungroupedTabs?.length || 0} ungrouped tabs`)
  } catch (error) {
    console.error("Error importing groups:", error)
    throw error
  }
}

async function getOldTabs(): Promise<chrome.tabs.Tab[]> {
  try {
    const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000)
    const allTabs = await chrome.tabs.query({})
    
    const oldTabs = allTabs.filter(tab => {
      const createdTime = tabCreationTimes.get(tab.id!)
      return createdTime && createdTime < sevenDaysAgo
    })
    
    console.log(`Found ${oldTabs.length} tabs older than 7 days`)
    return oldTabs
  } catch (error) {
    console.error("Error getting old tabs:", error)
    return []
  }
}

function getDomainFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url)
    if (urlObj.protocol === "chrome:" || urlObj.protocol === "chrome-extension:") {
      return null
    }
    return urlObj.hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

function getColorForDomain(domain: string): chrome.tabGroups.ColorEnum {
  const colors: chrome.tabGroups.ColorEnum[] = [
    "grey", "blue", "red", "yellow", "green", "pink", "purple", "cyan", "orange"
  ]

  let hash = 0
  for (let i = 0; i < domain.length; i++) {
    hash = domain.charCodeAt(i) + ((hash << 5) - hash)
  }

  return colors[Math.abs(hash) % colors.length]
}