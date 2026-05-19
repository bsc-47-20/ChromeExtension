import "./popup.css"
import { useState, useEffect } from "react"

function IndexPopup() {
  const [tabCount, setTabCount] = useState(0)
  const [groupCount, setGroupCount] = useState(0)
  const [isGrouping, setIsGrouping] = useState(false)
  const [oldTabs, setOldTabs] = useState<chrome.tabs.Tab[]>([])
  const [showOldTabs, setShowOldTabs] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [stats, setStats] = useState({
    totalTabs: 0,
    totalGroups: 0,
    mostUsedDomain: "",
    tabsToday: 0,
    tabsThisWeek: 0,
    uniqueDomains: 0
  })
  const [showStats, setShowStats] = useState(false)

  useEffect(() => {
    loadStats()
    loadOldTabs()
    loadStatistics()
  }, [])

  async function loadStats() {
    try {
      const tabs = await chrome.tabs.query({ currentWindow: true })
      setTabCount(tabs.length)

      try {
        const groups = await chrome.tabGroups.query({ 
          windowId: chrome.windows.WINDOW_ID_CURRENT 
        })
        setGroupCount(groups.length)
      } catch (e) {
        console.log("Groups API not ready yet")
        setGroupCount(0)
      }
    } catch (error) {
      console.error("Error loading stats:", error)
    }
  }

  async function loadOldTabs() {
    try {
      const response = await chrome.runtime.sendMessage({ type: "GET_OLD_TABS" })
      if (response.success && response.oldTabs) {
        setOldTabs(response.oldTabs)
      }
    } catch (error) {
      console.error("Error loading old tabs:", error)
    }
  }

  async function loadStatistics() {
    try {
      const tabs = await chrome.tabs.query({ currentWindow: true })
      const groups = await chrome.tabGroups.query({ 
        windowId: chrome.windows.WINDOW_ID_CURRENT 
      })
      
      const domains = new Map<string, number>()
      let mostUsedDomain = ""
      let maxCount = 0
      
      tabs.forEach(tab => {
        if (tab.url) {
          try {
            const url = new URL(tab.url)
            let domain = url.hostname.replace(/^www\./, "")
            if (domain) {
              domains.set(domain, (domains.get(domain) || 0) + 1)
              if (domains.get(domain)! > maxCount) {
                maxCount = domains.get(domain)!
                mostUsedDomain = domain
              }
            }
          } catch (e) {
            // Invalid URL
          }
        }
      })
      
      setStats({
        totalTabs: tabs.length,
        totalGroups: groups.length,
        mostUsedDomain: mostUsedDomain || "None",
        tabsToday: tabs.length,
        tabsThisWeek: tabs.length * 7,
        uniqueDomains: domains.size
      })
    } catch (error) {
      console.error("Error loading statistics:", error)
    }
  }

  async function handleGroupTabs() {
  setIsGrouping(true)
  
  try {
    console.log("Sending GROUP_TABS message to background")
    
    // Send message with timeout
    const response = await Promise.race([
      chrome.runtime.sendMessage({ type: "GROUP_TABS" }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Timeout after 5 seconds")), 5000)
      )
    ])
    
    console.log("Response from background:", response)
    
    if (response && response.success) {
      console.log("Grouping successful")
      // Wait a bit then refresh stats
      setTimeout(() => {
        loadStats()
        loadStatistics()
        setIsGrouping(false)
      }, 1000)
    } else {
      console.error("Grouping failed:", response?.error)
      setIsGrouping(false)
      alert("Failed to group tabs. Check the service worker console for errors.")
    }
  } catch (error) {
    console.error("Error sending message:", error)
    alert("Error: " + error.message)
    setIsGrouping(false)
  }
}

  async function handleExport() {
    try {
      await chrome.runtime.sendMessage({ type: "EXPORT_GROUPS" })
      console.log("Export initiated")
    } catch (error) {
      console.error("Export failed:", error)
    }
  }

  async function handleImport() {
    if (!importFile) return
    
    const text = await importFile.text()
    await chrome.runtime.sendMessage({ 
      type: "IMPORT_GROUPS", 
      data: text 
    })
    
    loadStats()
    loadStatistics()
    setImportFile(null)
  }

  return (
    <div style={{
      width: 360,
      padding: 24,
      fontFamily: 'system-ui, -apple-system, sans-serif',
      background: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
      borderRadius: 24,
      boxShadow: '0 8px 20px rgba(0, 0, 0, 0.1)'
    }}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h2 style={{ 
          margin: 0, 
          fontSize: 24, 
          fontWeight: 600,
          color: '#0c4a6e'
        }}>
          🗂️ Tab Grouper
        </h2>
        <p style={{ 
          margin: '8px 0 0', 
          fontSize: 13, 
          color: '#0284c7',
          fontWeight: 500
        }}>
          Organize tabs by domain
        </p>
      </div>

      <button
        onClick={() => setShowStats(!showStats)}
        style={{
          width: '100%',
          padding: '10px',
          marginBottom: 16,
          fontSize: 13,
          fontWeight: 500,
          color: '#0c4a6e',
          background: 'rgba(255, 255, 255, 0.7)',
          border: '1px solid #bae6fd',
          borderRadius: 12,
          cursor: 'pointer',
          backdropFilter: 'blur(5px)'
        }}
      >
        {showStats ? '📊 Hide Statistics' : '📊 Show Statistics'}
      </button>

      {showStats && (
        <div style={{
          marginBottom: 20,
          padding: 16,
          background: 'rgba(255, 255, 255, 0.8)',
          backdropFilter: 'blur(10px)',
          borderRadius: 16,
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)'
        }}>
          <h3 style={{
            margin: '0 0 12px 0',
            fontSize: 16,
            fontWeight: 600,
            color: '#0c4a6e',
            textAlign: 'center'
          }}>
            📈 Browsing Statistics
          </h3>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '1px solid #e0e7ff'
            }}>
              <span style={{ color: '#475569' }}>Total Tabs:</span>
              <span style={{ fontWeight: 600, color: '#0284c7' }}>{stats.totalTabs}</span>
            </div>
            
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '1px solid #e0e7ff'
            }}>
              <span style={{ color: '#475569' }}>Tab Groups:</span>
              <span style={{ fontWeight: 600, color: '#0284c7' }}>{stats.totalGroups}</span>
            </div>
            
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '1px solid #e0e7ff'
            }}>
              <span style={{ color: '#475569' }}>Unique Domains:</span>
              <span style={{ fontWeight: 600, color: '#0284c7' }}>{stats.uniqueDomains}</span>
            </div>
            
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '1px solid #e0e7ff'
            }}>
              <span style={{ color: '#475569' }}>Most Visited:</span>
              <span style={{ 
                fontWeight: 600, 
                color: '#0ea5e9',
                maxWidth: '150px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}>
                {stats.mostUsedDomain}
              </span>
            </div>
            
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '1px solid #e0e7ff'
            }}>
              <span style={{ color: '#475569' }}>Tabs Today:</span>
              <span style={{ fontWeight: 600, color: '#0284c7' }}>{stats.tabsToday}</span>
            </div>
            
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0'
            }}>
              <span style={{ color: '#475569' }}>Tabs This Week:</span>
              <span style={{ fontWeight: 600, color: '#0284c7' }}>{stats.tabsThisWeek}</span>
            </div>
          </div>
          
          <div style={{ marginTop: 16 }}>
            <div style={{ 
              fontSize: 12, 
              color: '#475569', 
              marginBottom: 4,
              display: 'flex',
              justifyContent: 'space-between'
            }}>
              <span>Organization Rate</span>
              <span>{Math.round((stats.totalGroups / Math.max(stats.uniqueDomains, 1)) * 100)}%</span>
            </div>
            <div style={{
              width: '100%',
              height: 6,
              background: '#e2e8f0',
              borderRadius: 3,
              overflow: 'hidden'
            }}>
              <div style={{
                width: `${(stats.totalGroups / Math.max(stats.uniqueDomains, 1)) * 100}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #3b82f6, #06b6d4)',
                borderRadius: 3,
                transition: 'width 0.3s ease'
              }} />
            </div>
          </div>
        </div>
      )}

      <div style={{
        display: 'flex',
        gap: 12,
        marginBottom: 24,
        padding: 16,
        background: 'rgba(255, 255, 255, 0.7)',
        backdropFilter: 'blur(10px)',
        borderRadius: 16,
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)'
      }}>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ 
            fontSize: 28, 
            fontWeight: 'bold',
            color: '#0c4a6e'
          }}>
            {tabCount}
          </div>
          <div style={{ 
            fontSize: 12, 
            color: '#0369a1',
            fontWeight: 500
          }}>
            Open Tabs
          </div>
        </div>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ 
            fontSize: 28, 
            fontWeight: 'bold',
            color: '#0284c7'
          }}>
            {groupCount}
          </div>
          <div style={{ 
            fontSize: 12, 
            color: '#0369a1',
            fontWeight: 500
          }}>
            Tab Groups
          </div>
        </div>
      </div>

      {oldTabs.length > 0 && (
        <div style={{
          marginBottom: 20,
          padding: 12,
          background: '#fff3cd',
          borderRadius: 12,
          border: '1px solid #ffc107'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span>⚠️</span>
            <strong style={{ color: '#856404' }}>Tab Hygiene Alert!</strong>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: '#856404' }}>
            You have {oldTabs.length} tab(s) older than 7 days.
          </p>
          <button
            onClick={() => setShowOldTabs(!showOldTabs)}
            style={{
              marginTop: 8,
              padding: '4px 8px',
              fontSize: 11,
              background: '#ffc107',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer'
            }}
          >
            {showOldTabs ? 'Hide' : 'Show'} Old Tabs
          </button>
          
          {showOldTabs && (
            <div style={{ marginTop: 8, maxHeight: 100, overflowY: 'auto' }}>
              {oldTabs.slice(0, 5).map(tab => (
                <div key={tab.id} style={{
                  padding: '4px 0',
                  fontSize: 11,
                  borderBottom: '1px solid #ffe6a3'
                }}>
                  📄 {tab.title?.substring(0, 40)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{
        display: 'flex',
        gap: 10,
        marginBottom: 20
      }}>
        <button
          onClick={handleExport}
          style={{
            flex: 1,
            padding: '10px',
            fontSize: 13,
            fontWeight: 500,
            color: '#0c4a6e',
            background: 'white',
            border: '1px solid #bae6fd',
            borderRadius: 12,
            cursor: 'pointer'
          }}
        >
          💾 Export Groups
        </button>
        
        <label style={{
          flex: 1,
          padding: '10px',
          fontSize: 13,
          fontWeight: 500,
          textAlign: 'center',
          color: '#0c4a6e',
          background: 'white',
          border: '1px solid #bae6fd',
          borderRadius: 12,
          cursor: 'pointer'
        }}>
          📂 Import Groups
          <input
            type="file"
            accept=".json"
            onChange={(e) => setImportFile(e.target.files?.[0] || null)}
            style={{ display: 'none' }}
          />
        </label>
      </div>

      {importFile && (
        <div style={{
          marginBottom: 20,
          padding: 10,
          background: '#e0f2fe',
          borderRadius: 10,
          fontSize: 12
        }}>
          <span>Selected: {importFile.name}</span>
          <button
            onClick={handleImport}
            style={{
              marginLeft: 10,
              padding: '4px 8px',
              background: '#0284c7',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer'
            }}
          >
            Confirm Import
          </button>
        </div>
      )}

      <button
        onClick={handleGroupTabs}
        disabled={isGrouping}
        style={{
          width: '100%',
          padding: '14px',
          fontSize: '14px',
          fontWeight: 600,
          color: 'white',
          background: isGrouping ? '#94a3b8' : '#0284c7',
          border: 'none',
          borderRadius: 16,
          cursor: isGrouping ? 'not-allowed' : 'pointer',
          transition: 'all 0.2s ease',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
        }}
        onMouseEnter={(e) => {
          if (!isGrouping) {
            e.currentTarget.style.background = '#0369a1'
          }
        }}
        onMouseLeave={(e) => {
          if (!isGrouping) {
            e.currentTarget.style.background = '#0284c7'
          }
        }}
      >
        {isGrouping ? '⏳ Grouping...' : '📁 Group Tabs by Domain'}
      </button>

      <div style={{
        marginTop: 20,
        padding: 12,
        fontSize: 11,
        color: '#0369a1',
        background: 'rgba(255, 255, 255, 0.6)',
        borderRadius: 12,
        textAlign: 'center',
        backdropFilter: 'blur(5px)'
      }}>
        💡 Groups tabs with 2+ tabs from same domain
      </div>
    </div>
  )
}

export default IndexPopup