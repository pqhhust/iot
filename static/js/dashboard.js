/**
 * IoT Smart Farm Dashboard - JavaScript
 * Main dashboard functionality and API interactions
 */

// =============================================================================
// Configuration
// =============================================================================

const CONFIG = {
    API_BASE:  '',
    REFRESH_INTERVAL:  5000,          // 5 seconds
    CONNECTION_CHECK_INTERVAL: 30000, // 30 seconds
    MAX_HISTORY_POINTS: 20,
    MAX_ACTIVITY_ITEMS: 15,
    TOAST_DURATION: 4000,
    GAUGE_MAX_TEMP: 50,
    GAUGE_MAX_HUMID: 100,
    GAUGE_CIRCUMFERENCE: 502         // 2 * PI * 80 (radius)
};

// =============================================================================
// State Management
// =============================================================================

const state = {
    currentGauge: 'temperature',
    isConnected: false,
    lastTemperature:  null,
    lastHumidity: null,
    dataHistory:  {
        temperature: [],
        humidity: [],
        timestamps: []
    },
    chart: null,
    refreshTimer: null,
    connectionTimer: null
};

// =============================================================================
// DOM Elements
// =============================================================================

const elements = {
    // Stats
    tempValue: document.getElementById('tempValue'),
    humidValue: document.getElementById('humidValue'),
    pumpStatus: document.getElementById('pumpStatus'),
    networkStatus: document.getElementById('networkStatus'),
    
    // Progress bars
    tempProgress: document.getElementById('tempProgress'),
    humidProgress: document.getElementById('humidProgress'),
    
    // Trends
    tempTrend: document.getElementById('tempTrend'),
    humidTrend: document.getElementById('humidTrend'),
    
    // Indicators
    pumpIndicator: document.getElementById('pumpIndicator'),
    pumpToggle: document.getElementById('pumpToggle'),
    pumpModeText: document.getElementById('pumpModeText'),
    networkBars: document.getElementById('networkBars'),
    networkLatency: document.getElementById('networkLatency'),
    
    // Connection
    connectionDot: document.getElementById('connectionDot'),
    connectionStatus: document.getElementById('connectionStatus'),
    
    // Gauge
    gaugeFill: document.getElementById('gaugeFill'),
    gaugeValue: document.getElementById('gaugeValue'),
    gaugeUnit: document.getElementById('gaugeUnit'),
    gaugeLabel: document.getElementById('gaugeLabel'),
    btnGaugeTemp: document.getElementById('btnGaugeTemp'),
    btnGaugeHumid: document.getElementById('btnGaugeHumid'),
    
    // Chart
    trendChart: document.getElementById('trendChart'),
    chartTabs: document.querySelectorAll('.chart-tab'),
    
    // Activity
    activityLog: document.getElementById('activityLog'),
    lastUpdated: document.getElementById('lastUpdated'),
    
    // Buttons
    refreshBtn:  document.getElementById('refreshBtn'),
    btnCheckConnection: document.getElementById('btnCheckConnection'),
    btnSendCloud: document.getElementById('btnSendCloud'),
    btnExportData: document.getElementById('btnExportData'),
    btnClearLog: document.getElementById('btnClearLog'),
    
    // Sidebar & Mobile
    sidebar: document.getElementById('sidebar'),
    sidebarOverlay: document.getElementById('sidebarOverlay'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    navLinks: document.querySelectorAll('.nav-link'),
    
    // Toast
    toastContainer:  document.getElementById('toastContainer')
};

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Format a number with specified decimal places
 */
function formatNumber(value, decimals = 1) {
    if (value === null || value === undefined || isNaN(value)) {
        return '--';
    }
    return Number(value).toFixed(decimals);
}

/**
 * Get current time string
 */
function getCurrentTime() {
    return new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

/**
 * Get current datetime string
 */
function getCurrentDateTime() {
    return new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

/**
 * Calculate percentage change between two values
 */
function calculateChange(current, previous) {
    if (previous === null || previous === 0) return 0;
    return ((current - previous) / previous * 100).toFixed(1);
}

/**
 * Debounce function to limit rapid calls
 */
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// =============================================================================
// Toast Notifications
// =============================================================================

/**
 * Show a toast notification
 */
function showToast(title, message, type = 'info') {
    const icons = {
        success: 'fa-check',
        error: 'fa-times',
        warning: 'fa-exclamation',
        info: 'fa-info'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <div class="toast-icon">
            <i class="fas ${icons[type] || icons.info}"></i>
        </div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
        <button class="toast-close" onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;

    elements.toastContainer.appendChild(toast);

    // Auto remove after duration
    setTimeout(() => {
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 300);
    }, CONFIG.TOAST_DURATION);
}

// =============================================================================
// Activity Log
// =============================================================================

/**
 * Add an entry to the activity log
 */
function addActivity(text, type = 'info') {
    const time = getCurrentTime();
    const item = document.createElement('div');
    item.className = 'activity-item';
    item.innerHTML = `
        <span class="activity-dot ${type}"></span>
        <div class="activity-content">
            <div class="activity-text">${text}</div>
            <div class="activity-time">${time}</div>
        </div>
    `;

    // Insert at the beginning
    elements.activityLog.insertBefore(item, elements.activityLog.firstChild);

    // Keep only max items
    while (elements.activityLog.children.length > CONFIG.MAX_ACTIVITY_ITEMS) {
        elements.activityLog.removeChild(elements.activityLog.lastChild);
    }
}

/**
 * Clear all activity log entries
 */
function clearActivityLog() {
    elements.activityLog.innerHTML = '';
    addActivity('Activity log cleared', 'info');
}

// =============================================================================
// Gauge Functions
// =============================================================================

/**
 * Update the gauge display
 */
function updateGauge(value, type) {
    const maxValue = type === 'temperature' ? CONFIG.GAUGE_MAX_TEMP : CONFIG.GAUGE_MAX_HUMID;
    const percentage = Math.min(Math.max(value / maxValue, 0), 1);
    const offset = CONFIG.GAUGE_CIRCUMFERENCE * (1 - percentage);

    // Update gauge fill
    elements.gaugeFill.style.strokeDashoffset = offset;
    
    // Update gauge class for gradient
    if (type === 'humidity') {
        elements.gaugeFill.classList.add('humidity');
    } else {
        elements.gaugeFill.classList.remove('humidity');
    }

    // Update display values
    elements.gaugeValue.textContent = formatNumber(value);
    elements.gaugeUnit.textContent = type === 'temperature' ? '°C' : '%';
    elements.gaugeLabel.textContent = type === 'temperature' ? 'Temperature' : 'Humidity';
}

/**
 * Switch gauge display type
 */
function switchGauge(type) {
    state.currentGauge = type;

    // Update button states
    elements.btnGaugeTemp.classList.toggle('active', type === 'temperature');
    elements.btnGaugeHumid.classList.toggle('active', type === 'humidity');

    // Update gauge with current value
    const value = type === 'temperature' ? state.lastTemperature : state.lastHumidity;
    if (value !== null) {
        updateGauge(value, type);
    } else {
        // Still update label and unit even if no data
        elements.gaugeValue.textContent = '--';
        elements.gaugeUnit.textContent = type === 'temperature' ? '°C' : '%';
        elements.gaugeLabel.textContent = type === 'temperature' ? 'Temperature' : 'Humidity';
        
        // Update gauge gradient class
        if (type === 'humidity') {
            elements.gaugeFill.classList.add('humidity');
        } else {
            elements.gaugeFill.classList.remove('humidity');
        }
    }
}

// =============================================================================
// Chart Functions
// =============================================================================

/**
 * Initialize the trend chart
 */
function initChart() {
    const ctx = elements.trendChart.getContext('2d');
    
    state.chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label:  'Temperature (°C)',
                    data:  [],
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    pointBackgroundColor:  '#f59e0b',
                    borderWidth: 2
                },
                {
                    label: 'Humidity (%)',
                    data: [],
                    borderColor: '#06b6d4',
                    backgroundColor: 'rgba(6, 182, 212, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    pointBackgroundColor:  '#06b6d4',
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode:  'index'
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleColor: '#f8fafc',
                    bodyColor: '#94a3b8',
                    borderColor: 'rgba(148, 163, 184, 0.2)',
                    borderWidth: 1,
                    cornerRadius: 8,
                    padding: 12,
                    displayColors: true,
                    boxPadding: 6
                }
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(148, 163, 184, 0.08)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#64748b',
                        font: {
                            size: 11
                        },
                        maxRotation: 0
                    }
                },
                y: {
                    grid:  {
                        color: 'rgba(148, 163, 184, 0.08)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#64748b',
                        font: {
                            size: 11
                        },
                        padding: 8
                    },
                    beginAtZero: true
                }
            }
        }
    });
}

/**
 * Update chart with new data
 */
function updateChart(temperature, humidity, timestamp) {
    if (! state.chart) return;

    const history = state.dataHistory;
    
    // Add new data
    history.temperature.push(temperature);
    history.humidity.push(humidity);
    history.timestamps.push(timestamp);

    // Keep only max points
    if (history.timestamps.length > CONFIG.MAX_HISTORY_POINTS) {
        history.temperature.shift();
        history.humidity.shift();
        history.timestamps.shift();
    }

    // Update chart
    state.chart.data.labels = history.timestamps;
    state.chart.data.datasets[0].data = history.temperature;
    state.chart.data.datasets[1].data = history.humidity;
    state.chart.update('none');
}

// =============================================================================
// API Functions
// =============================================================================

/**
 * Fetch the latest sensor data from the server
 */
async function fetchLatestData() {
    try {
        const response = await fetch(`${CONFIG.API_BASE}/api/latest`);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        updateDashboard(data);
        return data;
        
    } catch (error) {
        console.error('Error fetching data:', error);
        addActivity('Failed to fetch sensor data', 'danger');
        return null;
    }
}

/**
 * Check network connection status
 */
async function checkConnection() {
    updateConnectionStatus('checking');
    
    try {
        const response = await fetch(`${CONFIG.API_BASE}/api/check-connection`);
        const data = await response.json();
        
        if (data.connection === 'ok') {
            state.isConnected = true;
            updateConnectionStatus('online');
            updateNetworkDisplay(data.latency_ms);
            addActivity(`Network connected (${data.latency_ms?.toFixed(0)}ms)`, 'success');
        } else {
            state.isConnected = false;
            updateConnectionStatus('offline');
            updateNetworkDisplay(null, 'Failed');
            addActivity('Network connection failed', 'warning');
        }
        
        return data;
        
    } catch (error) {
        console.error('Connection check error:', error);
        state.isConnected = false;
        updateConnectionStatus('offline');
        updateNetworkDisplay(null, 'Error');
        addActivity('Network check failed', 'danger');
        return null;
    }
}

/**
 * Send data to ThingsBoard cloud
 */
async function sendToCloud() {
    if (state.lastTemperature === null || state.lastHumidity === null) {
        showToast('No Data', 'No sensor data available to send', 'warning');
        return;
    }

    addActivity('Sending data to ThingsBoard...', 'info');
    
    try {
        const response = await fetch(`${CONFIG.API_BASE}/api/send-to-cloud`, {
            method: 'POST',
            headers:  {
                'Content-Type':  'application/json'
            },
            body: JSON.stringify({
                temperature: state.lastTemperature,
                humidity: state.lastHumidity
            })
        });
        
        const data = await response.json();
        
        if (data.status === 'success') {
            showToast('Success', 'Data sent to ThingsBoard successfully', 'success');
            addActivity('Data sent to cloud successfully', 'success');
        } else {
            throw new Error(data.details || 'Unknown error');
        }
        
    } catch (error) {
        console.error('Cloud send error:', error);
        showToast('Error', `Failed to send data:  ${error.message}`, 'error');
        addActivity('Failed to send data to cloud', 'danger');
    }
}

/**
 * Export sensor data as JSON file
 */
function exportData() {
    const exportData = {
        exported_at: new Date().toISOString(),
        current_readings: {
            temperature: state.lastTemperature,
            humidity: state.lastHumidity
        },
        history: state.dataHistory
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sensor-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Exported', 'Sensor data exported successfully', 'success');
    addActivity('Data exported to JSON file', 'success');
}

// =============================================================================
// UI Update Functions
// =============================================================================

/**
 * Update the dashboard with new data
 */
function updateDashboard(data) {
    if (!data) return;

    const { temperature, humidity, pump_status, last_updated } = data;

    // Update temperature
    if (temperature !== null) {
        // Calculate trend
        if (state.lastTemperature !== null) {
            const change = calculateChange(temperature, state.lastTemperature);
            updateTrend(elements.tempTrend, change);
        }
        
        state.lastTemperature = temperature;
        elements.tempValue.textContent = `${formatNumber(temperature)}°C`;
        
        // Update progress bar (0-50°C range)
        const tempPercent = Math.min((temperature / CONFIG.GAUGE_MAX_TEMP) * 100, 100);
        elements.tempProgress.style.width = `${tempPercent}%`;
    }

    // Update humidity
    if (humidity !== null) {
        // Calculate trend
        if (state.lastHumidity !== null) {
            const change = calculateChange(humidity, state.lastHumidity);
            updateTrend(elements.humidTrend, change);
        }
        
        state.lastHumidity = humidity;
        elements.humidValue.textContent = `${formatNumber(humidity)}%`;
        
        // Update progress bar
        elements.humidProgress.style.width = `${humidity}%`;
    }

    // Update pump status
    if (pump_status) {
        const isOn = pump_status.toLowerCase() === 'on';
        elements.pumpStatus.textContent = pump_status.toUpperCase();
        elements.pumpToggle.checked = isOn;
        elements.pumpIndicator.classList.toggle('active', isOn);
    }

    // Update gauge
    if (state.currentGauge === 'temperature' && temperature !== null) {
        updateGauge(temperature, 'temperature');
    } else if (state.currentGauge === 'humidity' && humidity !== null) {
        updateGauge(humidity, 'humidity');
    }

    // Update chart
    if (temperature !== null && humidity !== null) {
        const timestamp = new Date().toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });
        updateChart(temperature, humidity, timestamp);
    }

    // Update last updated time
    if (last_updated) {
        elements.lastUpdated.textContent = last_updated;
    } else {
        elements.lastUpdated.textContent = getCurrentDateTime();
    }
}

/**
 * Update trend indicator
 */
function updateTrend(element, change) {
    const numChange = parseFloat(change);
    
    element.classList.remove('up', 'down');
    
    if (numChange > 0) {
        element.classList.add('up');
        element.innerHTML = `<i class="fas fa-arrow-up"></i><span>${Math.abs(numChange)}%</span>`;
    } else if (numChange < 0) {
        element.classList.add('down');
        element.innerHTML = `<i class="fas fa-arrow-down"></i><span>${Math.abs(numChange)}%</span>`;
    } else {
        element.innerHTML = `<i class="fas fa-minus"></i><span>0%</span>`;
    }
}

/**
 * Update connection status indicator
 */
function updateConnectionStatus(status) {
    elements.connectionDot.classList.remove('online', 'offline', 'checking');
    elements.connectionDot.classList.add(status);
    
    const statusTexts = {
        online: 'Connected',
        offline: 'Disconnected',
        checking: 'Checking...'
    };
    
    elements.connectionStatus.textContent = statusTexts[status] || 'Unknown';
}

/**
 * Update network display
 */
function updateNetworkDisplay(latency, status = null) {
    if (status) {
        elements.networkStatus.textContent = status;
        elements.networkLatency.textContent = '--ms';
        elements.networkBars.className = 'network-bars poor';
        return;
    }

    if (latency !== null && latency !== undefined) {
        elements.networkLatency.textContent = `${latency.toFixed(0)}ms`;
        
        // Determine signal strength based on latency
        let strength = 'excellent';
        if (latency > 500) strength = 'poor';
        else if (latency > 200) strength = 'fair';
        else if (latency > 100) strength = 'good';
        
        elements.networkBars.className = `network-bars ${strength}`;
        elements.networkStatus.textContent = strength.charAt(0).toUpperCase() + strength.slice(1);
    }
}

// =============================================================================
// Refresh Functions
// =============================================================================

/**
 * Refresh all dashboard data
 */
async function refreshData() {
    const btn = elements.refreshBtn;
    const icon = btn.querySelector('i');
    
    // Add spinning animation
    icon.classList.add('fa-spin');
    btn.disabled = true;
    
    try {
        await Promise.all([
            fetchLatestData(),
            checkConnection()
        ]);
        
        addActivity('Dashboard refreshed', 'success');
        
    } catch (error) {
        console.error('Refresh error:', error);
        addActivity('Failed to refresh dashboard', 'danger');
    } finally {
        // Remove spinning animation
        icon.classList.remove('fa-spin');
        btn.disabled = false;
    }
}

/**
 * Start auto-refresh timers
 */
function startAutoRefresh() {
    // Clear existing timers
    stopAutoRefresh();
    
    // Start data refresh timer
    state.refreshTimer = setInterval(fetchLatestData, CONFIG.REFRESH_INTERVAL);
    
    // Start connection check timer
    state.connectionTimer = setInterval(checkConnection, CONFIG.CONNECTION_CHECK_INTERVAL);
}

/**
 * Stop auto-refresh timers
 */
function stopAutoRefresh() {
    if (state.refreshTimer) {
        clearInterval(state.refreshTimer);
        state.refreshTimer = null;
    }
    
    if (state.connectionTimer) {
        clearInterval(state.connectionTimer);
        state.connectionTimer = null;
    }
}

// =============================================================================
// Sidebar Functions
// =============================================================================

/**
 * Toggle mobile sidebar
 */
function toggleSidebar() {
    elements.sidebar.classList.toggle('open');
    elements.sidebarOverlay.classList.toggle('show');
    document.body.classList.toggle('sidebar-open');
}

/**
 * Close mobile sidebar
 */
function closeSidebar() {
    elements.sidebar.classList.remove('open');
    elements.sidebarOverlay.classList.remove('show');
    document.body.classList.remove('sidebar-open');
}

// =============================================================================
// Event Listeners
// =============================================================================

/**
 * Initialize all event listeners
 */
function initEventListeners() {
    // Refresh button
    elements.refreshBtn.addEventListener('click', refreshData);
    
    // Connection check button
    elements.btnCheckConnection.addEventListener('click', async () => {
        elements.btnCheckConnection.disabled = true;
        await checkConnection();
        elements.btnCheckConnection.disabled = false;
    });
    
    // Send to cloud button
    elements.btnSendCloud.addEventListener('click', async () => {
        elements.btnSendCloud.disabled = true;
        await sendToCloud();
        elements.btnSendCloud.disabled = false;
    });
    
    // Export data button
    elements.btnExportData.addEventListener('click', exportData);
    
    // Clear activity log button
    elements.btnClearLog.addEventListener('click', clearActivityLog);
    
    // Gauge toggle buttons
    elements.btnGaugeTemp.addEventListener('click', () => switchGauge('temperature'));
    elements.btnGaugeHumid.addEventListener('click', () => switchGauge('humidity'));
    
    // Chart tabs
    elements.chartTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            elements.chartTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            // Could implement different time periods here
        });
    });
    
    // Mobile menu button
    if (elements.mobileMenuBtn) {
        elements.mobileMenuBtn.addEventListener('click', toggleSidebar);
    }
    
    // Sidebar overlay click to close
    if (elements.sidebarOverlay) {
        elements.sidebarOverlay.addEventListener('click', closeSidebar);
    }
    
    // Navigation links
    elements.navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Update active state
            elements.navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            // Close mobile sidebar
            closeSidebar();
            
            // Get page name
            const page = link.dataset.page;
            addActivity(`Navigated to ${page}`, 'info');
        });
    });
    
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + R: Refresh
        if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
            e.preventDefault();
            refreshData();
        }
        
        // Escape: Close sidebar
        if (e.key === 'Escape') {
            closeSidebar();
        }
    });
    
    // Visibility change:  pause/resume auto-refresh
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            stopAutoRefresh();
        } else {
            startAutoRefresh();
            fetchLatestData();
        }
    });
    
    // Window resize handler
    window.addEventListener('resize', debounce(() => {
        if (window.innerWidth > 768) {
            closeSidebar();
        }
        
        // Resize chart
        if (state.chart) {
            state.chart.resize();
        }
    }, 250));
}

// =============================================================================
// Initialization
// =============================================================================

/**
 * Initialize the dashboard
 */
async function init() {
    console.log('🌱 Initializing IoT Smart Farm Dashboard...');
    
    try {
        // Initialize chart
        initChart();
        
        // Initialize event listeners
        initEventListeners();
        
        // Initial data fetch
        addActivity('Dashboard initialized', 'info');
        await checkConnection();
        await fetchLatestData();
        
        // Start auto-refresh
        startAutoRefresh();
        
        console.log('✅ Dashboard initialized successfully');
        
    } catch (error) {
        console.error('❌ Dashboard initialization error:', error);
        addActivity('Dashboard initialization failed', 'danger');
        showToast('Error', 'Failed to initialize dashboard', 'error');
    }
}

// Start initialization when DOM is ready
document.addEventListener('DOMContentLoaded', init);

// =============================================================================
// Export for debugging (optional)
// =============================================================================

window.dashboard = {
    state,
    CONFIG,
    refreshData,
    checkConnection,
    sendToCloud,
    exportData,
    addActivity,
    showToast
};