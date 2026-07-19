const db = require('../config/db');

// ─── Report engine ────────────────────────────────────────────────────────────
// Every report is generated from real vendor-scoped data for a date range and an
// optional business module. Each builder returns { columns, rows, totals, charts }
// and the engine wraps that with meta + a period summary.
//
// Module → product category mapping (car_wash uses its own booking tables).
const MODULE_CATEGORY = { petrol: 1, gas: 2, spare_parts: 3 };

const MONEY = 'money';
const NUM = 'number';
const TEXT = 'text';
const DATE = 'date';

const toNum = (v) => Number.parseFloat(v || 0) || 0;

// Sum a numeric column across rows (used for table totals).
const sumBy = (rows, key) => rows.reduce((s, r) => s + toNum(r[key]), 0);

// Adds "AND p.category_id = ?" style filtering when a single module is selected.
const categoryClause = (moduleKey, alias = 'p') => {
  const categoryId = MODULE_CATEGORY[moduleKey];
  return categoryId ? { sql: ` AND ${alias}.category_id = ?`, params: [categoryId] } : { sql: '', params: [] };
};

const REPORTS = {
  // ── 1. Sales (per order line) ───────────────────────────────────────────────
  sales: {
    title: 'Sales Report',
    async build({ vendorId, from, to, moduleKey }) {
      const cat = categoryClause(moduleKey);
      const [rows] = await db.query(
        `SELECT DATE(o.created_at) AS date, o.id AS order_id,
                COALESCE(u.username, 'Customer') AS customer,
                p.name AS product, oi.quantity, oi.unit_price, oi.subtotal, o.status
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         LEFT JOIN customers c ON c.id = o.customer_id
         LEFT JOIN users u ON u.id = c.user_id
         WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?${cat.sql}
         ORDER BY o.created_at DESC LIMIT 5000`,
        [vendorId, from, to, ...cat.params]
      );
      return {
        columns: [
          { key: 'date', label: 'Date', type: DATE },
          { key: 'order_id', label: 'Order', type: TEXT },
          { key: 'customer', label: 'Customer', type: TEXT },
          { key: 'product', label: 'Product', type: TEXT },
          { key: 'quantity', label: 'Qty', type: NUM },
          { key: 'unit_price', label: 'Unit Price', type: MONEY },
          { key: 'subtotal', label: 'Subtotal', type: MONEY },
          { key: 'status', label: 'Status', type: TEXT },
        ],
        rows,
        totals: { quantity: sumBy(rows, 'quantity'), subtotal: sumBy(rows, 'subtotal') },
      };
    },
  },

  // ── 2. Orders ──────────────────────────────────────────────────────────────
  orders: {
    title: 'Orders Report',
    async build({ vendorId, from, to, moduleKey }) {
      const cat = categoryClause(moduleKey);
      const [rows] = await db.query(
        `SELECT o.id AS order_id, DATE(o.created_at) AS date,
                COALESCE(u.username, 'Customer') AS customer,
                o.status, o.payment_status,
                COUNT(DISTINCT oi.id) AS items,
                COALESCE(SUM(oi.subtotal), 0) AS amount
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         LEFT JOIN customers c ON c.id = o.customer_id
         LEFT JOIN users u ON u.id = c.user_id
         WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?${cat.sql}
         GROUP BY o.id ORDER BY o.created_at DESC LIMIT 5000`,
        [vendorId, from, to, ...cat.params]
      );
      return {
        columns: [
          { key: 'order_id', label: 'Order', type: TEXT },
          { key: 'date', label: 'Date', type: DATE },
          { key: 'customer', label: 'Customer', type: TEXT },
          { key: 'items', label: 'Items', type: NUM },
          { key: 'status', label: 'Status', type: TEXT },
          { key: 'payment_status', label: 'Payment', type: TEXT },
          { key: 'amount', label: 'Amount', type: MONEY },
        ],
        rows,
        totals: { items: sumBy(rows, 'items'), amount: sumBy(rows, 'amount') },
      };
    },
  },

  // ── 3. Inventory (current stock snapshot) ──────────────────────────────────
  inventory: {
    title: 'Inventory Report',
    async build({ vendorId, moduleKey }) {
      const cat = categoryClause(moduleKey);
      const [rows] = await db.query(
        `SELECT p.name AS product, cat.name AS category, p.unit,
                COALESCE(i.stock, p.stock_quantity, 0) AS stock,
                p.cost_price, p.selling_price,
                COALESCE(i.stock, p.stock_quantity, 0) * COALESCE(p.cost_price, 0) AS stock_value,
                CASE WHEN COALESCE(i.stock, p.stock_quantity, 0) <= 0 THEN 'Out of stock'
                     WHEN COALESCE(i.stock, p.stock_quantity, 0) < 10 THEN 'Low'
                     ELSE 'In stock' END AS status
         FROM products p
         LEFT JOIN inventory i ON i.product_id = p.id
         LEFT JOIN categories cat ON cat.id = p.category_id
         WHERE p.vendor_id = ?${cat.sql}
         ORDER BY stock ASC LIMIT 5000`,
        [vendorId, ...cat.params]
      );
      return {
        columns: [
          { key: 'product', label: 'Product', type: TEXT },
          { key: 'category', label: 'Category', type: TEXT },
          { key: 'stock', label: 'Stock', type: NUM },
          { key: 'unit', label: 'Unit', type: TEXT },
          { key: 'cost_price', label: 'Cost', type: MONEY },
          { key: 'selling_price', label: 'Price', type: MONEY },
          { key: 'stock_value', label: 'Stock Value', type: MONEY },
          { key: 'status', label: 'Status', type: TEXT },
        ],
        rows,
        totals: { stock: sumBy(rows, 'stock'), stock_value: sumBy(rows, 'stock_value') },
      };
    },
  },

  // ── 4. Purchases ───────────────────────────────────────────────────────────
  purchase: {
    title: 'Purchase Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT pu.id AS purchase_id, DATE(pu.purchase_date) AS date,
                COALESCE(s.business_name, 'Unknown supplier') AS supplier,
                pu.invoice_number, pu.payment_status,
                COUNT(pi.id) AS items,
                COALESCE(SUM(pi.subtotal), pu.total_amount) AS amount
         FROM purchases pu
         LEFT JOIN suppliers s ON s.id = pu.supplier_id
         LEFT JOIN purchase_items pi ON pi.purchase_id = pu.id
         WHERE pu.vendor_id = ? AND DATE(pu.purchase_date) BETWEEN ? AND ?
         GROUP BY pu.id ORDER BY pu.purchase_date DESC LIMIT 5000`,
        [vendorId, from, to]
      );
      return {
        columns: [
          { key: 'purchase_id', label: 'Purchase', type: TEXT },
          { key: 'date', label: 'Date', type: DATE },
          { key: 'supplier', label: 'Supplier', type: TEXT },
          { key: 'invoice_number', label: 'Invoice', type: TEXT },
          { key: 'items', label: 'Items', type: NUM },
          { key: 'payment_status', label: 'Payment', type: TEXT },
          { key: 'amount', label: 'Amount', type: MONEY },
        ],
        rows,
        totals: { items: sumBy(rows, 'items'), amount: sumBy(rows, 'amount') },
      };
    },
  },

  // ── 5. Revenue (daily aggregation) ─────────────────────────────────────────
  revenue: {
    title: 'Revenue Report',
    async build({ vendorId, from, to, moduleKey }) {
      const cat = categoryClause(moduleKey);
      const [rows] = await db.query(
        `SELECT DATE(o.created_at) AS date,
                COUNT(DISTINCT o.id) AS orders,
                COALESCE(SUM(oi.subtotal), 0) AS revenue,
                COALESCE(SUM(DISTINCT o.admin_commission), 0) AS commission,
                COALESCE(SUM(oi.subtotal), 0) - COALESCE(SUM(DISTINCT o.admin_commission), 0) AS net
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?${cat.sql}
         GROUP BY DATE(o.created_at) ORDER BY date ASC`,
        [vendorId, from, to, ...cat.params]
      );
      return {
        columns: [
          { key: 'date', label: 'Date', type: DATE },
          { key: 'orders', label: 'Orders', type: NUM },
          { key: 'revenue', label: 'Revenue', type: MONEY },
          { key: 'commission', label: 'Commission', type: MONEY },
          { key: 'net', label: 'Net', type: MONEY },
        ],
        rows,
        totals: {
          orders: sumBy(rows, 'orders'), revenue: sumBy(rows, 'revenue'),
          commission: sumBy(rows, 'commission'), net: sumBy(rows, 'net'),
        },
        charts: { revenue: rows.map((r) => ({ label: r.date, value: toNum(r.revenue) })) },
      };
    },
  },

  // ── 6. Expenses (purchases are the vendor's cost of goods) ─────────────────
  expense: {
    title: 'Expense Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT DATE(pu.purchase_date) AS date, 'Stock purchase' AS category,
                COALESCE(s.business_name, 'Unknown supplier') AS description,
                COALESCE(SUM(pi.subtotal), pu.total_amount) AS amount
         FROM purchases pu
         LEFT JOIN suppliers s ON s.id = pu.supplier_id
         LEFT JOIN purchase_items pi ON pi.purchase_id = pu.id
         WHERE pu.vendor_id = ? AND DATE(pu.purchase_date) BETWEEN ? AND ?
         GROUP BY pu.id ORDER BY pu.purchase_date DESC LIMIT 5000`,
        [vendorId, from, to]
      );
      return {
        columns: [
          { key: 'date', label: 'Date', type: DATE },
          { key: 'category', label: 'Category', type: TEXT },
          { key: 'description', label: 'Description', type: TEXT },
          { key: 'amount', label: 'Amount', type: MONEY },
        ],
        rows,
        totals: { amount: sumBy(rows, 'amount') },
      };
    },
  },

  // ── 7. Profit & Loss ───────────────────────────────────────────────────────
  profit_loss: {
    title: 'Profit & Loss Report',
    async build({ vendorId, from, to, moduleKey }) {
      const cat = categoryClause(moduleKey);
      const [[rev]] = await db.query(
        `SELECT COALESCE(SUM(oi.subtotal), 0) AS revenue,
                COALESCE(SUM(DISTINCT o.admin_commission), 0) AS commission
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?${cat.sql}`,
        [vendorId, from, to, ...cat.params]
      );
      const [[exp]] = await db.query(
        `SELECT COALESCE(SUM(total_amount), 0) AS expenses
         FROM purchases WHERE vendor_id = ? AND DATE(purchase_date) BETWEEN ? AND ?`,
        [vendorId, from, to]
      );
      const [[wash]] = await db.query(
        `SELECT COALESCE(SUM(total_price), 0) AS wash_revenue
         FROM car_wash_bookings
         WHERE vendor_id = ? AND status = 'completed' AND DATE(created_at) BETWEEN ? AND ?`,
        [vendorId, from, to]
      ).catch(() => [[{ wash_revenue: 0 }]]);

      const productRevenue = toNum(rev.revenue);
      const washRevenue = moduleKey && moduleKey !== 'car_wash' && moduleKey !== 'all' ? 0 : toNum(wash.wash_revenue);
      const totalRevenue = productRevenue + washRevenue;
      const commission = toNum(rev.commission);
      const expenses = toNum(exp.expenses);
      const net = totalRevenue - expenses - commission;

      const rows = [
        { line: 'Product sales revenue', type: 'Income', amount: productRevenue },
        { line: 'Car wash revenue', type: 'Income', amount: washRevenue },
        { line: 'Total revenue', type: 'Income', amount: totalRevenue },
        { line: 'Purchases / cost of goods', type: 'Expense', amount: -expenses },
        { line: 'Platform commission', type: 'Expense', amount: -commission },
        { line: 'Net profit', type: 'Result', amount: net },
      ];
      return {
        columns: [
          { key: 'line', label: 'Line item', type: TEXT },
          { key: 'type', label: 'Type', type: TEXT },
          { key: 'amount', label: 'Amount', type: MONEY },
        ],
        rows,
        totals: { amount: net },
        charts: {
          profit: [
            { label: 'Revenue', value: totalRevenue },
            { label: 'Expenses', value: expenses },
            { label: 'Commission', value: commission },
            { label: 'Net profit', value: net },
          ],
        },
      };
    },
  },

  // ── 8. Customers ───────────────────────────────────────────────────────────
  customer: {
    title: 'Customer Report',
    async build({ vendorId, from, to, moduleKey }) {
      const cat = categoryClause(moduleKey);
      const [rows] = await db.query(
        `SELECT COALESCE(u.username, 'Customer') AS customer, u.phone, u.email,
                COUNT(DISTINCT o.id) AS orders,
                COALESCE(SUM(oi.subtotal), 0) AS total_spent,
                MAX(DATE(o.created_at)) AS last_order
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         LEFT JOIN customers c ON c.id = o.customer_id
         LEFT JOIN users u ON u.id = c.user_id
         WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?${cat.sql}
         GROUP BY o.customer_id ORDER BY total_spent DESC LIMIT 5000`,
        [vendorId, from, to, ...cat.params]
      );
      return {
        columns: [
          { key: 'customer', label: 'Customer', type: TEXT },
          { key: 'phone', label: 'Phone', type: TEXT },
          { key: 'orders', label: 'Orders', type: NUM },
          { key: 'total_spent', label: 'Total Spent', type: MONEY },
          { key: 'last_order', label: 'Last Order', type: DATE },
        ],
        rows,
        totals: { orders: sumBy(rows, 'orders'), total_spent: sumBy(rows, 'total_spent') },
      };
    },
  },

  // ── 9. Suppliers ───────────────────────────────────────────────────────────
  supplier: {
    title: 'Supplier Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT s.business_name AS supplier, s.contact_person, s.phone, s.location,
                COUNT(DISTINCT pu.id) AS purchases,
                COALESCE(SUM(pu.total_amount), 0) AS total_amount,
                MAX(DATE(pu.purchase_date)) AS last_purchase
         FROM suppliers s
         LEFT JOIN purchases pu ON pu.supplier_id = s.id
              AND DATE(pu.purchase_date) BETWEEN ? AND ?
         WHERE s.vendor_id = ?
         GROUP BY s.id ORDER BY total_amount DESC LIMIT 5000`,
        [from, to, vendorId]
      );
      return {
        columns: [
          { key: 'supplier', label: 'Supplier', type: TEXT },
          { key: 'contact_person', label: 'Contact', type: TEXT },
          { key: 'phone', label: 'Phone', type: TEXT },
          { key: 'purchases', label: 'Purchases', type: NUM },
          { key: 'total_amount', label: 'Total', type: MONEY },
          { key: 'last_purchase', label: 'Last Purchase', type: DATE },
        ],
        rows,
        totals: { purchases: sumBy(rows, 'purchases'), total_amount: sumBy(rows, 'total_amount') },
      };
    },
  },

  // ── 10. Drivers ────────────────────────────────────────────────────────────
  driver: {
    title: 'Driver Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT CONCAT(COALESCE(d.first_name, ''), ' ', COALESCE(d.last_name, '')) AS driver,
                d.plate_number, d.status, d.rating,
                COUNT(dl.id) AS deliveries,
                SUM(CASE WHEN dl.status = 'delivered' THEN 1 ELSE 0 END) AS completed,
                COALESCE(SUM(dl.payout), 0) AS payout
         FROM drivers d
         LEFT JOIN deliveries dl ON dl.driver_id = d.id
              AND DATE(dl.created_at) BETWEEN ? AND ?
         WHERE d.vendor_id = ?
         GROUP BY d.id ORDER BY completed DESC LIMIT 5000`,
        [from, to, vendorId]
      );
      return {
        columns: [
          { key: 'driver', label: 'Driver', type: TEXT },
          { key: 'plate_number', label: 'Vehicle', type: TEXT },
          { key: 'deliveries', label: 'Deliveries', type: NUM },
          { key: 'completed', label: 'Completed', type: NUM },
          { key: 'rating', label: 'Rating', type: NUM },
          { key: 'payout', label: 'Payout', type: MONEY },
          { key: 'status', label: 'Status', type: TEXT },
        ],
        rows,
        totals: {
          deliveries: sumBy(rows, 'deliveries'), completed: sumBy(rows, 'completed'),
          payout: sumBy(rows, 'payout'),
        },
      };
    },
  },

  // ── 11. Deliveries ─────────────────────────────────────────────────────────
  delivery: {
    title: 'Delivery Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT dl.id AS delivery_id, dl.order_id, DATE(dl.created_at) AS date,
                CONCAT(COALESCE(d.first_name, ''), ' ', COALESCE(d.last_name, '')) AS driver,
                dl.status, dl.distance_km, dl.payout, dl.delivered_at
         FROM deliveries dl
         JOIN orders o ON o.id = dl.order_id
         LEFT JOIN drivers d ON d.id = dl.driver_id
         WHERE o.vendor_id = ? AND DATE(dl.created_at) BETWEEN ? AND ?
         ORDER BY dl.created_at DESC LIMIT 5000`,
        [vendorId, from, to]
      );
      return {
        columns: [
          { key: 'delivery_id', label: 'Delivery', type: TEXT },
          { key: 'order_id', label: 'Order', type: TEXT },
          { key: 'date', label: 'Date', type: DATE },
          { key: 'driver', label: 'Driver', type: TEXT },
          { key: 'distance_km', label: 'Distance (km)', type: NUM },
          { key: 'payout', label: 'Payout', type: MONEY },
          { key: 'status', label: 'Status', type: TEXT },
        ],
        rows,
        totals: { distance_km: sumBy(rows, 'distance_km'), payout: sumBy(rows, 'payout') },
      };
    },
  },

  // ── 12. Car Wash bookings ──────────────────────────────────────────────────
  car_wash: {
    title: 'Car Wash Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT b.booking_code, DATE(b.created_at) AS date, b.customer_name AS customer,
                b.service_name AS service, b.vehicle_type_name AS vehicle, b.vehicle_plate AS plate,
                w.name AS worker, b.status, b.payment_status, b.total_price
         FROM car_wash_bookings b
         LEFT JOIN car_wash_workers w ON w.id = b.worker_id
         WHERE b.vendor_id = ? AND DATE(b.created_at) BETWEEN ? AND ?
         ORDER BY b.created_at DESC LIMIT 5000`,
        [vendorId, from, to]
      );
      return {
        columns: [
          { key: 'booking_code', label: 'Booking', type: TEXT },
          { key: 'date', label: 'Date', type: DATE },
          { key: 'customer', label: 'Customer', type: TEXT },
          { key: 'service', label: 'Service', type: TEXT },
          { key: 'vehicle', label: 'Vehicle', type: TEXT },
          { key: 'worker', label: 'Worker', type: TEXT },
          { key: 'status', label: 'Status', type: TEXT },
          { key: 'payment_status', label: 'Payment', type: TEXT },
          { key: 'total_price', label: 'Total', type: MONEY },
        ],
        rows,
        totals: { total_price: sumBy(rows, 'total_price') },
      };
    },
  },

  // ── 16. Commission ─────────────────────────────────────────────────────────
  commission: {
    title: 'Commission Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT o.id AS order_id, DATE(o.created_at) AS date, o.status,
                o.total_amount, o.admin_commission, o.vendor_net_amount
         FROM orders o
         WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?
         ORDER BY o.created_at DESC LIMIT 5000`,
        [vendorId, from, to]
      );
      return {
        columns: [
          { key: 'order_id', label: 'Order', type: TEXT },
          { key: 'date', label: 'Date', type: DATE },
          { key: 'status', label: 'Status', type: TEXT },
          { key: 'total_amount', label: 'Order Total', type: MONEY },
          { key: 'admin_commission', label: 'Commission', type: MONEY },
          { key: 'vendor_net_amount', label: 'Vendor Net', type: MONEY },
        ],
        rows,
        totals: {
          total_amount: sumBy(rows, 'total_amount'),
          admin_commission: sumBy(rows, 'admin_commission'),
          vendor_net_amount: sumBy(rows, 'vendor_net_amount'),
        },
      };
    },
  },

  // ── 17. Employee performance (car wash workers) ────────────────────────────
  employee_performance: {
    title: 'Employee Performance Report',
    async build({ vendorId, from, to }) {
      const [rows] = await db.query(
        `SELECT w.name AS employee, w.phone, w.status, w.rating,
                COUNT(b.id) AS jobs,
                SUM(CASE WHEN b.status = 'completed' THEN 1 ELSE 0 END) AS completed,
                COALESCE(SUM(CASE WHEN b.status = 'completed' THEN b.total_price ELSE 0 END), 0) AS revenue
         FROM car_wash_workers w
         LEFT JOIN car_wash_bookings b ON b.worker_id = w.id
              AND DATE(b.created_at) BETWEEN ? AND ?
         WHERE w.vendor_id = ? AND w.is_active = 1
         GROUP BY w.id ORDER BY completed DESC LIMIT 5000`,
        [from, to, vendorId]
      );
      return {
        columns: [
          { key: 'employee', label: 'Employee', type: TEXT },
          { key: 'phone', label: 'Phone', type: TEXT },
          { key: 'jobs', label: 'Jobs', type: NUM },
          { key: 'completed', label: 'Completed', type: NUM },
          { key: 'rating', label: 'Rating', type: NUM },
          { key: 'revenue', label: 'Revenue', type: MONEY },
          { key: 'status', label: 'Status', type: TEXT },
        ],
        rows,
        totals: {
          jobs: sumBy(rows, 'jobs'), completed: sumBy(rows, 'completed'),
          revenue: sumBy(rows, 'revenue'),
        },
      };
    },
  },
};

// Module-specific sales reports reuse the sales builder with a forced module.
['petrol', 'gas', 'spare_parts'].forEach((mod) => {
  const labels = { petrol: 'Petrol Sales Report', gas: 'Gas Sales Report', spare_parts: 'Spare Parts Sales Report' };
  REPORTS[`${mod}_sales`] = {
    title: labels[mod],
    forcedModule: mod,
    build: (ctx) => REPORTS.sales.build({ ...ctx, moduleKey: mod }),
  };
});

// Period summary shown above every report.
async function buildSummary({ vendorId, from, to, moduleKey }) {
  const cat = categoryClause(moduleKey);

  const [[orderAgg]] = await db.query(
    `SELECT COUNT(DISTINCT o.id) AS total_orders,
            COUNT(DISTINCT CASE WHEN LOWER(o.status) = 'delivered' THEN o.id END) AS completed_orders,
            COUNT(DISTINCT CASE WHEN LOWER(o.status) = 'cancelled' THEN o.id END) AS cancelled_orders,
            COUNT(DISTINCT CASE WHEN LOWER(o.status) = 'pending' THEN o.id END) AS pending_orders,
            COUNT(DISTINCT o.customer_id) AS customers,
            COALESCE(SUM(oi.subtotal), 0) AS revenue,
            COALESCE(SUM(DISTINCT o.admin_commission), 0) AS commission
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     JOIN products p ON p.id = oi.product_id
     WHERE o.vendor_id = ? AND DATE(o.created_at) BETWEEN ? AND ?${cat.sql}`,
    [vendorId, from, to, ...cat.params]
  );

  const [[expenseAgg]] = await db.query(
    `SELECT COALESCE(SUM(total_amount), 0) AS expenses
     FROM purchases WHERE vendor_id = ? AND DATE(purchase_date) BETWEEN ? AND ?`,
    [vendorId, from, to]
  );

  const [[inv]] = await db.query(
    `SELECT COALESCE(SUM(COALESCE(i.stock, p.stock_quantity, 0) * COALESCE(p.cost_price, 0)), 0) AS inventory_value
     FROM products p LEFT JOIN inventory i ON i.product_id = p.id
     WHERE p.vendor_id = ?${cat.sql}`,
    [vendorId, ...cat.params]
  );

  let washRevenue = 0;
  let washBookings = 0;
  if (!moduleKey || moduleKey === 'all' || moduleKey === 'car_wash') {
    const [[wash]] = await db.query(
      `SELECT COUNT(*) AS bookings,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN total_price ELSE 0 END), 0) AS revenue
       FROM car_wash_bookings WHERE vendor_id = ? AND DATE(created_at) BETWEEN ? AND ?`,
      [vendorId, from, to]
    );
    washRevenue = toNum(wash.revenue);
    washBookings = Number(wash.bookings || 0);
  }

  const revenue = toNum(orderAgg.revenue) + washRevenue;
  const expenses = toNum(expenseAgg.expenses);
  const commission = toNum(orderAgg.commission);

  return {
    total_orders: Number(orderAgg.total_orders || 0) + washBookings,
    completed_orders: Number(orderAgg.completed_orders || 0),
    cancelled_orders: Number(orderAgg.cancelled_orders || 0),
    pending_orders: Number(orderAgg.pending_orders || 0),
    revenue,
    expenses,
    net_profit: revenue - expenses - commission,
    commission,
    inventory_value: toNum(inv.inventory_value),
    customers: Number(orderAgg.customers || 0),
  };
}

const ReportEngineModel = {
  REPORT_TYPES: Object.keys(REPORTS).map((key) => ({ key, title: REPORTS[key].title })),

  async generate({ vendorId, type, from, to, moduleKey = 'all' }) {
    const report = REPORTS[type];
    if (!report) {
      const err = new Error('Unknown report type.');
      err.statusCode = 400;
      throw err;
    }
    // A report bound to a module (e.g. Gas Sales) ignores a conflicting module filter.
    const effectiveModule = report.forcedModule || (moduleKey === 'all' ? null : moduleKey);

    const [summary, body] = await Promise.all([
      buildSummary({ vendorId, from, to, moduleKey: effectiveModule }),
      report.build({ vendorId, from, to, moduleKey: effectiveModule }),
    ]);

    return {
      meta: {
        type,
        title: report.title,
        from,
        to,
        module: report.forcedModule || moduleKey,
        generated_at: new Date().toISOString(),
        row_count: body.rows.length,
      },
      summary,
      columns: body.columns,
      rows: body.rows,
      totals: body.totals || {},
      charts: body.charts || {},
    };
  },
};

module.exports = ReportEngineModel;
