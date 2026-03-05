// --- State Management ---
let state = {
    menu: [],
    tables: [],
    orders: [], // Kitchen orders: {id, tableId, items, status, timestamp}
    history: [] // Completed bills: {id, tableNumber, items, total, date}
};

const GST_RATE = 0.18; // 18% GST

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    if (state.menu.length === 0) seedDefaultMenu();
    if (state.tables.length === 0) seedDefaultTables();

    initNavigation();
    renderDashboard();
    renderTables();
    renderKitchen();
    renderMenuTable();
    renderHistory();
    updateDateTime();
    setInterval(updateDateTime, 1000);
});

function loadData() {
    const saved = localStorage.getItem('gastroSync_data');
    if (saved) {
        state = JSON.parse(saved);
        // Data Migration/Sanitization: Ensure all tables have necessary properties
        state.tables.forEach(table => {
            if (!table.currentOrder) table.currentOrder = { items: [] };
            if (!table.currentOrder.items) table.currentOrder.items = [];
            if (!table.billItems) table.billItems = [];
        });
        // Ensure necessary arrays exist
        if (!state.orders) state.orders = [];
        if (!state.history) state.history = [];
    }
}

function saveData() {
    localStorage.setItem('gastroSync_data', JSON.stringify(state));
    renderDashboard(); // Update stats whenever data changes
}

function seedDefaultMenu() {
    state.menu = [
        { id: 1, name: "Margherita Pizza", price: 12.99, category: "Main Course" },
        { id: 2, name: "Bruschetta", price: 6.50, category: "Starters" },
        { id: 3, name: "Pasta Carbonara", price: 14.50, category: "Main Course" },
        { id: 4, name: "Fresh Mojito", price: 5.99, category: "Drinks" },
        { id: 5, name: "Tiramisu", price: 7.99, category: "Desserts" }
    ];
    saveData();
}

function seedDefaultTables() {
    for (let i = 1; i <= 12; i++) {
        state.tables.push({
            id: i,
            number: i,
            status: 'available',
            currentOrder: { items: [] },
            billItems: []
        });
    }
    saveData();
}

// --- Navigation ---
function initNavigation() {
    const links = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('section');
    const title = document.getElementById('section-title');

    links.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const target = link.dataset.section;

            links.forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            sections.forEach(s => {
                s.classList.remove('active');
                if (s.id === `${target}-section`) s.classList.add('active');
            });

            title.textContent = target.charAt(0).toUpperCase() + target.slice(1);

            // Refresh specific section data if needed
            if (target === 'dashboard') renderDashboard();
            if (target === 'tables') renderTables();
            if (target === 'kitchen') renderKitchen();
            if (target === 'history') renderHistory();
        });
    });
}

function updateDateTime() {
    const now = new Date();
    document.getElementById('current-date').textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' | ' + now.toLocaleDateString();
}

// --- Dashboard Logic ---
function renderDashboard() {
    const today = new Date().toLocaleDateString();
    const todayHistory = state.history.filter(h => new Date(h.date).toLocaleDateString() === today);
    const totalSales = todayHistory.reduce((sum, h) => sum + h.total, 0);
    const activeTables = state.tables.filter(t => t.status !== 'available' || t.billItems.length > 0).length;
    const pendingOrders = state.orders.filter(o => (o.status === 'pending' || o.status === 'preparing') && !o.served).length;
    const toBeServedCount = state.orders.filter(o => o.status === 'ready' && !o.served).length;
    const completedOrdersCount = todayHistory.length;

    document.getElementById('stat-sales').textContent = `$${totalSales.toFixed(2)}`;
    document.getElementById('stat-active-tables').textContent = `${activeTables}/${state.tables.length}`;
    document.getElementById('stat-pending-orders').textContent = pendingOrders;
    document.getElementById('stat-to-be-served').textContent = toBeServedCount;
    document.getElementById('stat-completed-orders').textContent = completedOrdersCount;
}

// --- Table Management ---
function renderTables() {
    const grid = document.getElementById('tables-grid');
    grid.innerHTML = '';

    state.tables.forEach(table => {
        const card = document.createElement('div');
        card.className = `table-card ${table.status}`;
        card.innerHTML = `
            <div class="table-number">${table.number}</div>
            <div class="table-status">${table.status}</div>
        `;
        card.onclick = () => openOrderModal(table.id);
        grid.appendChild(card);
    });
}

// --- Order System ---
let currentTargetTableId = null;

function openOrderModal(tableId) {
    currentTargetTableId = tableId;
    const table = state.tables.find(t => t.id === tableId);
    const modal = document.getElementById('order-modal');
    document.getElementById('modal-table-title').textContent = `Order for Table #${table.number}`;

    // Reset order list view
    renderOrderSummary();
    renderMenuBrowser();

    modal.classList.add('active');
}

function renderMenuBrowser() {
    const categories = [...new Set(state.menu.map(m => m.category))];
    const tabsContainer = document.getElementById('menu-category-tabs');
    tabsContainer.innerHTML = '';

    // Add "All" tab
    const allTab = document.createElement('div');
    allTab.className = 'category-tab active';
    allTab.textContent = 'All';
    allTab.onclick = () => filterMenu('All');
    tabsContainer.appendChild(allTab);

    categories.forEach(cat => {
        const tab = document.createElement('div');
        tab.className = 'category-tab';
        tab.textContent = cat;
        tab.onclick = () => filterMenu(cat);
        tabsContainer.appendChild(tab);
    });

    filterMenu('All');
}

function filterMenu(category) {
    const grid = document.getElementById('modal-menu-grid');
    grid.innerHTML = '';

    // Update active tab UI
    document.querySelectorAll('.category-tab').forEach(t => {
        t.classList.toggle('active', t.textContent === category);
    });

    const items = category === 'All' ? state.menu : state.menu.filter(m => m.category === category);

    items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'menu-item-card';
        card.innerHTML = `
            <div>
                <div style="font-weight: 600">${item.name}</div>
                <div style="font-size: 0.75rem; color: var(--slate)">${item.category}</div>
            </div>
            <div style="margin-top: 10px; font-weight: 700; color: var(--primary)">$${item.price.toFixed(2)}</div>
        `;
        card.onclick = () => addToOrder(item.id);
        grid.appendChild(card);
    });
}

function addToOrder(itemId) {
    const table = state.tables.find(t => t.id === currentTargetTableId);
    const item = state.menu.find(m => m.id === itemId);

    const existing = table.currentOrder.items.find(i => i.id === itemId);
    if (existing) {
        existing.quantity++;
    } else {
        table.currentOrder.items.push({ ...item, quantity: 1 });
    }

    if (table.status === 'available') table.status = 'occupied';

    saveData();
    renderOrderSummary();
    renderTables();
}

function changeQty(itemId, delta) {
    const table = state.tables.find(t => t.id === currentTargetTableId);
    const itemIdx = table.currentOrder.items.findIndex(i => i.id === itemId);

    if (itemIdx === -1) return;

    table.currentOrder.items[itemIdx].quantity += delta;

    if (table.currentOrder.items[itemIdx].quantity <= 0) {
        table.currentOrder.items.splice(itemIdx, 1);
    }

    if (table.currentOrder.items.length === 0 && table.billItems.length === 0) {
        table.status = 'available';
    }

    saveData();
    renderOrderSummary();
    renderTables();
}

function renderOrderSummary() {
    const table = state.tables.find(t => t.id === currentTargetTableId);
    if (!table) return;

    // Render Current Kitchen Order
    const currentList = document.getElementById('order-items-list');
    currentList.innerHTML = '';
    table.currentOrder.items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'order-item-entry';
        row.innerHTML = `
            <div style="flex: 1">
                <div style="font-weight: 500">${item.name}</div>
                <div style="font-size: 0.8rem; color: var(--slate)">$${item.price.toFixed(2)}</div>
            </div>
            <div class="qty-control">
                <button class="qty-btn" onclick="changeQty(${item.id}, -1)">-</button>
                <span>${item.quantity}</span>
                <button class="qty-btn" onclick="changeQty(${item.id}, 1)">+</button>
            </div>
        `;
        currentList.appendChild(row);
    });

    // Render Confirmed Bill (Served Items)
    const billList = document.getElementById('bill-items-list');
    billList.innerHTML = '';
    let total = 0;
    table.billItems.forEach(item => {
        const row = document.createElement('div');
        row.className = 'order-item-entry';
        row.innerHTML = `
            <div style="flex: 1">
                <div style="font-weight: 500">${item.name}</div>
                <div style="font-size: 0.8rem; color: var(--slate)">$${item.price.toFixed(2)}</div>
            </div>
            <div style="width: 70px; text-align: right; font-weight: 600">
                x${item.quantity} | $${(item.price * item.quantity).toFixed(2)}
            </div>
        `;
        billList.appendChild(row);
        total += item.price * item.quantity;
    });

    document.getElementById('order-total-value').textContent = `$${total.toFixed(2)}`;
}

// --- Kitchen Logic ---
document.getElementById('send-to-kitchen-btn').onclick = () => {
    const table = state.tables.find(t => t.id === currentTargetTableId);
    if (table.currentOrder.items.length === 0) {
        alert("Please add items to the order first.");
        return;
    }

    const orderId = Date.now();
    state.orders.push({
        id: orderId,
        tableId: table.id,
        tableNumber: table.number,
        items: JSON.parse(JSON.stringify(table.currentOrder.items)), // Deep copy items
        status: 'pending',
        served: false,
        timestamp: new Date().toISOString()
    });

    // Move items to Bill Section immediately
    table.currentOrder.items.forEach(orderItem => {
        const existingBillItem = table.billItems.find(bi => bi.id === orderItem.id);
        if (existingBillItem) {
            existingBillItem.quantity += orderItem.quantity;
        } else {
            table.billItems.push({ ...orderItem });
        }
    });

    // Clear current selection
    table.currentOrder.items = [];
    table.status = 'occupied';

    saveData();
    renderOrderSummary();
    renderTables();
    document.getElementById('order-modal').classList.remove('active');
    renderKitchen();
    alert("Order sent to kitchen!");
};

function renderKitchen() {
    const grid = document.getElementById('kitchen-grid');
    grid.innerHTML = '';

    // Filter out orders that have been served to keep the screen clean, 
    // but keep "Ready" orders visible as requested.
    const displayOrders = state.orders.filter(o => !o.served);

    // Sort: Newest orders first (moving previous orders right/down)
    displayOrders.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    displayOrders.forEach(order => {
        const card = document.createElement('div');
        card.className = `order-card ${order.status === 'ready' ? 'ready-card' : ''}`;
        const timeElapsed = Math.floor((new Date() - new Date(order.timestamp)) / 60000);

        card.innerHTML = `
            <div class="order-header">
                <span style="font-weight: 700">Table #${order.tableNumber}</span>
                <span style="font-size: 0.8rem; color: var(--slate)">${timeElapsed}m ago</span>
            </div>
            <div class="order-body">
                ${order.items.map(i => `
                    <div class="order-item-row">
                        <span>${i.name}</span>
                        <span style="font-weight: 600">x${i.quantity}</span>
                    </div>
                `).join('')}
            </div>
            <div class="order-actions-bar">
                ${order.status !== 'ready'
                ? `<button class="btn btn-warning full-width" onclick="updateOrderStatus(${order.id}, 'preparing')">
                        ${order.status === 'preparing' ? 'Preparing...' : 'Start Preparing'}
                       </button>
                       <button class="btn btn-success" style="padding: 10px" onclick="updateOrderStatus(${order.id}, 'ready')" title="Mark Ready">
                        <i data-lucide="check"></i>
                       </button>`
                : `<button class="btn btn-success full-width" disabled style="opacity: 0.7">Ready</button>`
            }
            </div>
            <div class="order-actions-bar" style="border-top: 1px dashed var(--border); padding-top: 10px">
                <label style="display: flex; align-items: center; gap: 10px; cursor: ${order.status === 'ready' ? 'pointer' : 'not-allowed'}; opacity: ${order.status === 'ready' ? '1' : '0.5'}">
                    <input type="checkbox" 
                           ${order.status !== 'ready' ? 'disabled' : ''} 
                           ${order.served ? 'checked' : ''} 
                           onchange="markAsServed(${order.id}, this.checked)"
                           style="width: 18px; height: 18px">
                    <span style="font-weight: 600">Served to Table</span>
                </label>
            </div>
        `;
        grid.appendChild(card);
    });
    lucide.createIcons(); // Refresh icons for new buttons
}

function updateOrderStatus(orderId, newStatus) {
    const order = state.orders.find(o => o.id === orderId);
    if (order) {
        order.status = newStatus;
        saveData();
        renderKitchen();
        renderDashboard();
    }
}

// --- Updated Serving & Billing Logic ---
function markAsServed(orderId, isServed) {
    const order = state.orders.find(o => o.id === orderId);
    if (!order) return;

    order.served = isServed;

    saveData();
    renderKitchen();
    renderDashboard();
}

// --- Billing Logic ---
document.getElementById('generate-bill-btn').onclick = () => {
    const table = state.tables.find(t => t.id === currentTargetTableId);
    if (table.billItems.length === 0) {
        alert("No served items to bill yet.");
        return;
    }

    const subtotal = table.billItems.reduce((s, i) => s + (i.price * i.quantity), 0);
    const gst = subtotal * GST_RATE;
    const total = subtotal + gst;

    const receipt = document.getElementById('bill-receipt');
    receipt.innerHTML = `
        <div class="bill-header">
            <h2>GASTRO SYNC</h2>
            <p>123 Gourmet St, Food City</p>
            <p>Phone: (555) 123-4567</p>
        </div>
        <div class="bill-divider"></div>
        <p><strong>Table:</strong> #${table.number}</p>
        <p><strong>Date:</strong> ${new Date().toLocaleString()}</p>
        <div class="bill-divider"></div>
        ${table.billItems.map(i => `
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px">
                <span>${i.name} (x${i.quantity})</span>
                <span>$${(i.price * i.quantity).toFixed(2)}</span>
            </div>
        `).join('')}
        <div class="bill-divider"></div>
        <div style="display: flex; justify-content: space-between">
            <span>Subtotal:</span>
            <span>$${subtotal.toFixed(2)}</span>
        </div>
        <div style="display: flex; justify-content: space-between">
            <span>GST (18%):</span>
            <span>$${gst.toFixed(2)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-weight: 800; font-size: 1.2rem; margin-top: 10px">
            <span>TOTAL:</span>
            <span>$${total.toFixed(2)}</span>
        </div>
        <div class="bill-divider"></div>
        <p style="text-align: center; margin-top: 20px">Thank you for dining with us!</p>
    `;

    // Save to history
    state.history.push({
        id: Date.now(),
        tableNumber: table.number,
        items: [...table.billItems],
        total: total,
        date: new Date().toISOString()
    });

    // Reset table
    table.status = 'available';
    table.currentOrder.items = [];
    table.billItems = [];

    saveData();
    renderTables();
    document.getElementById('order-modal').classList.remove('active');
    document.getElementById('bill-modal').classList.add('active');
};

document.getElementById('close-bill-btn').onclick = () => {
    document.getElementById('bill-modal').classList.remove('active');
};

// --- Menu Management ---
const menuModal = document.getElementById('menu-modal');
const menuForm = document.getElementById('menu-item-form');

document.getElementById('add-menu-item-btn').onclick = () => {
    document.getElementById('menu-modal-title').textContent = 'Add Menu Item';
    menuForm.reset();
    document.getElementById('menu-item-id').value = '';
    menuModal.classList.add('active');
};

menuForm.onsubmit = (e) => {
    e.preventDefault();
    const id = document.getElementById('menu-item-id').value;
    const name = document.getElementById('menu-item-name').value;
    const category = document.getElementById('menu-item-category').value;
    const price = parseFloat(document.getElementById('menu-item-price').value);

    if (id) {
        // Edit
        const idx = state.menu.findIndex(m => m.id == id);
        state.menu[idx] = { id: parseInt(id), name, category, price };
    } else {
        // Add
        state.menu.push({ id: Date.now(), name, category, price });
    }

    saveData();
    renderMenuTable();
    menuModal.classList.remove('active');
};

function renderMenuTable() {
    const tbody = document.getElementById('menu-table-body');
    tbody.innerHTML = '';

    state.menu.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.name}</td>
            <td><span class="category-tab" style="pointer-events: none">${item.category}</span></td>
            <td>$${item.price.toFixed(2)}</td>
            <td>
                <button class="btn btn-secondary" style="padding: 5px 10px" onclick="editMenuItem(${item.id})">Edit</button>
                <button class="btn btn-danger" style="padding: 5px 10px" onclick="deleteMenuItem(${item.id})">Delete</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function editMenuItem(id) {
    const item = state.menu.find(m => m.id === id);
    document.getElementById('menu-modal-title').textContent = 'Edit Menu Item';
    document.getElementById('menu-item-id').value = item.id;
    document.getElementById('menu-item-name').value = item.name;
    document.getElementById('menu-item-category').value = item.category;
    document.getElementById('menu-item-price').value = item.price;
    menuModal.classList.add('active');
}

function deleteMenuItem(id) {
    if (confirm("Are you sure you want to delete this item?")) {
        state.menu = state.menu.filter(m => m.id !== id);
        saveData();
        renderMenuTable();
    }
}

// --- History Logic ---
function renderHistory() {
    const list = document.getElementById('history-list');
    const tableFilter = document.getElementById('history-table-filter').value;
    const dateFilter = document.getElementById('history-date-filter').value;

    list.innerHTML = '';

    // Populate table filter if not already done
    const tableFilterEl = document.getElementById('history-table-filter');
    if (tableFilterEl.options.length <= 1) {
        state.tables.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.number;
            opt.textContent = `Table ${t.number}`;
            tableFilterEl.appendChild(opt);
        });
    }

    let filtered = state.history;
    if (tableFilter !== 'all') {
        filtered = filtered.filter(h => h.tableNumber == tableFilter);
    }
    if (dateFilter) {
        filtered = filtered.filter(h => new Date(h.date).toLocaleDateString() === new Date(dateFilter).toLocaleDateString());
    }

    filtered.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(h => {
        const item = document.createElement('div');
        item.className = 'data-table mt-10';
        item.style.padding = '1.5rem';
        item.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center">
                <div>
                    <strong>Table #${h.tableNumber}</strong> - ${new Date(h.date).toLocaleString()}
                </div>
                <div style="font-weight: 700; color: var(--success); font-size: 1.1rem">
                    $${h.total.toFixed(2)}
                </div>
            </div>
            <div style="margin-top: 10px; font-size: 0.875rem; color: var(--slate)">
                ${h.items.map(i => `${i.name} (x${i.quantity})`).join(', ')}
            </div>
        `;
        list.appendChild(item);
    });
}

document.getElementById('history-table-filter').onchange = renderHistory;
document.getElementById('history-date-filter').onchange = renderHistory;

// --- Modal Close logic ---
document.querySelectorAll('.close-modal').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
    };
});

window.onclick = (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
    }
};

document.getElementById('refresh-btn').onclick = () => location.reload();
