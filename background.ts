export {}

console.log("Tab Grouper background script loaded!")

const tabCreationTimes = new Map<number, number>()

// Listen for new tabs to record their creation time
chrome.tabs.onCreated.addListener((tab) => {
  if (tab.id) {
    tabCreationTimes.set(tab.id, Date.now())
    console.log(`Tab ${tab.id} created at ${new Date(Date.now()).toLocaleString()}`)
  }
})

const [searchQuery, setSearchQuery] = useState("")

const filteredTabs = tabs.filter(tab =>
  tab.title?.toLowerCase().includes(searchQuery.toLowerCase())
)


// Optional: Clean up when tabs are removed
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
    // Call the grouping function and handle async response properly
    groupTabsByDomain()
      .then(() => {
        sendResponse({ success: true })
      })
      .catch((error) => {
        console.error("Grouping failed:", error)
        sendResponse({ success: false, error: error.message })
      })
    
    // Return true to indicate we'll send response asynchronously
    return true
  }
  
  return true
})

async function groupTabsByDomain() {
  console.log("Starting tab grouping...")
  
  try {
    // Step 1: Get all tabs in the current window
    const tabs = await chrome.tabs.query({ currentWindow: true })
    console.log(`Found ${tabs.length} tabs in current window`)
    
    // Step 2: Group tabs by domain
    const domainGroups = new Map<string, chrome.tabs.Tab[]>()

    tabs.forEach(tab => {
      if (!tab.url) {
        console.log("Tab has no URL, skipping:", tab.id)
        return
      }
      
      const domain = getDomainFromUrl(tab.url)
      if (!domain) {
        console.log("Could not extract domain from:", tab.url)
        return
      }

      console.log(`Tab ${tab.id} (${tab.title?.substring(0, 30)}) belongs to domain: ${domain}`)

      if (!domainGroups.has(domain)) {
        domainGroups.set(domain, [])
      }
      domainGroups.get(domain)!.push(tab)
    })

    console.log(`Found ${domainGroups.size} unique domains`)
    
    // Step 3: Create groups for domains with 2+ tabs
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

      try {
        // Create the tab group
        const groupId = await chrome.tabs.group({ tabIds })
        console.log(`Created group ${groupId} for ${domain}`)

        // Customize the group with a title and color
        await chrome.tabGroups.update(groupId, {
          title: domain,
          color: getColorForDomain(domain)
        })
        
        groupsCreated++
        console.log(`Successfully configured group ${groupId} with color ${getColorForDomain(domain)}`)
      } catch (groupError) {
        console.error(`Failed to create group for ${domain}:`, groupError)
      }
    }

    console.log(`Successfully created ${groupsCreated} tab groups from ${domainGroups.size} domains`)
    
    // Show a notification that grouping is complete
    if (groupsCreated > 0) {
      console.log(`✅ Grouped tabs into ${groupsCreated} groups`)
    } else {
      console.log("⚠️ No groups created. Need at least 2 tabs from the same domain.")
    }
    
  } catch (error) {
    console.error("Error in groupTabsByDomain:", error)
    throw error
  }
}

chrome.tabs.onCreated.addListener(async (tab) => {
  // Wait a bit for the URL to load
  setTimeout(() => {
    groupTabsByDomain()
  }, 2000)
})

chrome.commands.onCommand.addListener((command) => {
  if (command === "group-tabs") {
    groupTabsByDomain()
  }
})

const categories = {
  social: ["facebook.com", "twitter.com", "instagram.com","whatsapp.com"],
  shopping: ["amazon.com", "ebay.com", "etsy.com"],
  dev: ["github.com", "stackoverflow.com", "npmjs.com"]
}

function getCategoryForDomain(domain: string): string {
  for (const [category, domains] of Object.entries(categories)) {
    if (domains.includes(domain)) {
      return category
    }
  }
  return "other"
}

function getDomainFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url)
    
    // Skip Chrome internal pages
    if (urlObj.protocol === "chrome:" || 
        urlObj.protocol === "chrome-extension:" ||
        urlObj.protocol === "about:" ||
        urlObj.protocol === "edge:") {
      return null
    }
    
    // Remove "www." prefix and return the hostname
    return urlObj.hostname.replace(/^www\./, "")
  } catch (error) {
    console.warn("Failed to parse URL:", url, error)
    return null
  }
}

function getColorForDomain(domain: string): chrome.tabGroups.ColorEnum {
  const colors: chrome.tabGroups.ColorEnum[] = [
    "grey", "blue", "red", "yellow", "green", "pink", "purple", "cyan", "orange"
  ]

  // Create a simple hash from the domain name
  let hash = 0
  for (let i = 0; i < domain.length; i++) {
    hash = domain.charCodeAt(i) + ((hash << 5) - hash)
  }

  // Use absolute value to ensure positive index
  const colorIndex = Math.abs(hash) % colors.length
  const selectedColor = colors[colorIndex]
  
  console.log(`Assigned color ${selectedColor} to domain ${domain}`)
  return selectedColor
}

// Optional: Log when the service worker wakes up
chrome.runtime.onStartup.addListener(() => {
  console.log("Tab Grouper extension started")
})

// Optional: Log when the extension is installed
chrome.runtime.onInstalled.addListener((details) => {
  console.log("Tab Grouper extension installed/updated:", details.reason)
})