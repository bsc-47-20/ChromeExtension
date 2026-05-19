import "./popup.css"

import { useState, useEffect } from "react"

function IndexPopup() {
  const [tabCount, setTabCount] = useState(0)
  const [groupCount, setGroupCount] = useState(0)
  const [isGrouping, setIsGrouping] = useState(false)

  useEffect(() => {
    loadStats()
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

  async function handleGroupTabs() {
    setIsGrouping(true)
    
    try {
      await chrome.runtime.sendMessage({ type: "GROUP_TABS" })
      
      setTimeout(() => {
        loadStats()
        setIsGrouping(false)
      }, 1000)
    } catch (error) {
      console.error("Error grouping tabs:", error)
      setIsGrouping(false)
    }
  }

  return (
    <div style={{
      width: 320,
      padding: 24,
      fontFamily: 'system-ui, -apple-system, sans-serif',
      background: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
      borderRadius: 20,
      boxShadow: '0 8px 20px rgba(0, 0, 0, 0.1)',
      // This creates a "rounded" appearance by adding margin
      margin: 8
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