const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const STORE_PATH = path.join(DATA_DIR, 'store.json');
if (!fs.existsSync(STORE_PATH)) {
  const seedPath = path.join(ROOT, 'data', 'store.json');
  if (fs.existsSync(seedPath) && path.resolve(seedPath) !== path.resolve(STORE_PATH)) fs.copyFileSync(seedPath, STORE_PATH);
  else fs.writeFileSync(STORE_PATH, JSON.stringify({ users: [], products: [], orders: [], messages: [] }, null, 2));
}
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-this-secret-before-deploying';

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.static(path.join(ROOT, 'public')));

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch (error) {
    console.error('Không thể đọc dữ liệu:', error.message);
    throw new Error('Không thể đọc dữ liệu hệ thống.');
  }
}

function writeStore(data) {
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function makeId(prefix = '') {
  return `${prefix}${crypto.randomBytes(8).toString('hex')}`;
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function setAuthCookie(res, user) {
  res.cookie('medimarket_token', signToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function optionalAuth(req, _res, next) {
  const token = req.cookies.medimarket_token;
  if (!token) return next();
  try {
    req.user = jwt.verify(token, JWT_SECRET);
  } catch (_error) {
    req.user = null;
  }
  next();
}

function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    next();
  });
}

function requireSeller(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'seller') {
      return res.status(403).json({ error: 'Chức năng này dành cho tài khoản người bán.' });
    }
    next();
  });
}

const allowedMime = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${allowedMime[file.mimetype] || '.jpg'}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!allowedMime[file.mimetype]) return cb(new Error('Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF.'));
    cb(null, true);
  }
});

function cleanProduct(product) {
  return {
    id: product.id,
    sellerId: product.sellerId,
    sellerName: product.sellerName,
    name: product.name,
    category: product.category,
    price: product.price,
    stock: product.stock,
    condition: product.condition,
    description: product.description,
    image: product.image,
    phone: product.phone,
    createdAt: product.createdAt,
    active: product.active
  };
}

// Authentication
app.post('/api/auth/register', (req, res) => {
  const { name, email, password, phone, role, storeName } = req.body || {};
  if (!name || !email || !password || !phone) return res.status(400).json({ error: 'Vui lòng điền đầy đủ họ tên, email, số điện thoại và mật khẩu.' });
  if (String(password).length < 8) return res.status(400).json({ error: 'Mật khẩu cần có ít nhất 8 ký tự.' });
  if (!/^\S+@\S+\.\S+$/.test(String(email))) return res.status(400).json({ error: 'Email chưa đúng định dạng.' });
  const chosenRole = role === 'seller' ? 'seller' : 'buyer';
  const store = readStore();
  const normalizedEmail = String(email).trim().toLowerCase();
  if (store.users.some((user) => user.email === normalizedEmail)) return res.status(409).json({ error: 'Email này đã được đăng ký.' });
  const user = {
    id: makeId('usr_'),
    name: String(name).trim().slice(0, 80),
    email: normalizedEmail,
    phone: String(phone).trim().slice(0, 24),
    role: chosenRole,
    storeName: chosenRole === 'seller' ? String(storeName || name).trim().slice(0, 100) : '',
    passwordHash: bcrypt.hashSync(String(password), 12),
    createdAt: new Date().toISOString()
  };
  store.users.push(user);
  writeStore(store);
  setAuthCookie(res, user);
  res.status(201).json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, storeName: user.storeName } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const store = readStore();
  const user = store.users.find((item) => item.email === String(email || '').trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password || ''), user.passwordHash)) return res.status(401).json({ error: 'Email hoặc mật khẩu chưa chính xác.' });
  setAuthCookie(res, user);
  res.json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, storeName: user.storeName } });
});

app.post('/api/auth/become-seller', requireAuth, (req, res) => {
  const store = readStore();
  const user = store.users.find((item) => item.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
  const storeName = String((req.body || {}).storeName || user.name).trim().slice(0, 100);
  if (!storeName) return res.status(400).json({ error: 'Vui lòng nhập tên gian hàng.' });
  user.role = 'seller';
  user.storeName = storeName;
  writeStore(store);
  setAuthCookie(res, user);
  res.json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, storeName: user.storeName } });
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('medimarket_token', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
});

app.get('/api/auth/me', optionalAuth, (req, res) => {
  if (!req.user) return res.json({ user: null });
  const store = readStore();
  const user = store.users.find((item) => item.id === req.user.id);
  if (!user) return res.json({ user: null });
  res.json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, storeName: user.storeName } });
});

// Products
app.get('/api/products', (req, res) => {
  const store = readStore();
  let products = store.products.filter((product) => product.active !== false && product.stock > 0);
  const q = String(req.query.q || '').trim().toLocaleLowerCase('vi');
  const category = String(req.query.category || '').trim();
  if (q) products = products.filter((p) => `${p.name} ${p.category} ${p.sellerName} ${p.description}`.toLocaleLowerCase('vi').includes(q));
  if (category && category !== 'Tất cả') products = products.filter((p) => p.category === category);
  switch (req.query.sort) {
    case 'price-asc': products.sort((a, b) => a.price - b.price); break;
    case 'price-desc': products.sort((a, b) => b.price - a.price); break;
    default: products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  res.json({ products: products.map(cleanProduct), total: products.length });
});

app.get('/api/products/mine', requireSeller, (req, res) => {
  const store = readStore();
  const products = store.products.filter((p) => p.sellerId === req.user.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ products: products.map(cleanProduct) });
});

app.post('/api/products', requireSeller, upload.single('image'), (req, res) => {
  const { name, category, price, stock, condition, description, phone } = req.body || {};
  const numericPrice = Number(price);
  const numericStock = Number(stock);
  if (!name || !category || !Number.isFinite(numericPrice) || numericPrice <= 0 || !Number.isInteger(numericStock) || numericStock < 1) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Vui lòng kiểm tra tên, danh mục, giá bán và số lượng sản phẩm.' });
  }
  const store = readStore();
  const user = store.users.find((item) => item.id === req.user.id);
  const product = {
    id: makeId('prd_'),
    sellerId: user.id,
    sellerName: user.storeName || user.name,
    name: String(name).trim().slice(0, 120),
    category: String(category).trim().slice(0, 60),
    price: Math.round(numericPrice),
    stock: numericStock,
    condition: String(condition || 'Mới 100%').slice(0, 40),
    description: String(description || '').trim().slice(0, 1200),
    image: req.file ? `/uploads/${req.file.filename}` : '/assets/product-firstaid.svg',
    phone: String(phone || user.phone).trim().slice(0, 24),
    createdAt: new Date().toISOString(),
    active: true
  };
  store.products.push(product);
  writeStore(store);
  res.status(201).json({ product: cleanProduct(product) });
});

app.patch('/api/products/:id', requireSeller, upload.single('image'), (req, res) => {
  const store = readStore();
  const product = store.products.find((p) => p.id === req.params.id && p.sellerId === req.user.id);
  if (!product) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(404).json({ error: 'Không tìm thấy sản phẩm của bạn.' });
  }
  const { name, category, price, stock, condition, description, phone, active } = req.body || {};
  if (name) product.name = String(name).trim().slice(0, 120);
  if (category) product.category = String(category).trim().slice(0, 60);
  if (price !== undefined && Number(price) > 0) product.price = Math.round(Number(price));
  if (stock !== undefined && Number.isInteger(Number(stock)) && Number(stock) >= 0) product.stock = Number(stock);
  if (condition) product.condition = String(condition).slice(0, 40);
  if (description !== undefined) product.description = String(description).trim().slice(0, 1200);
  if (phone) product.phone = String(phone).trim().slice(0, 24);
  if (active !== undefined) product.active = String(active) === 'true';
  if (req.file) {
    const oldImage = product.image;
    product.image = `/uploads/${req.file.filename}`;
    if (oldImage && oldImage.startsWith('/uploads/')) {
      const oldPath = path.join(UPLOAD_DIR, path.basename(oldImage));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
  }
  writeStore(store);
  res.json({ product: cleanProduct(product) });
});

app.delete('/api/products/:id', requireSeller, (req, res) => {
  const store = readStore();
  const product = store.products.find((p) => p.id === req.params.id && p.sellerId === req.user.id);
  if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm của bạn.' });
  product.active = false;
  product.stock = 0;
  writeStore(store);
  res.json({ ok: true });
});

// Orders
app.post('/api/orders', requireAuth, (req, res) => {
  const { items, receiverName, phone, address, note } = req.body || {};
  if (!Array.isArray(items) || !items.length || !receiverName || !phone || !address) return res.status(400).json({ error: 'Vui lòng nhập thông tin nhận hàng và sản phẩm cần mua.' });
  const store = readStore();
  const normalizedItems = [];
  for (const item of items) {
    const product = store.products.find((p) => p.id === item.productId && p.active !== false);
    const qty = Number(item.quantity);
    if (!product || !Number.isInteger(qty) || qty < 1) return res.status(400).json({ error: 'Một sản phẩm trong giỏ hàng không còn khả dụng.' });
    if (product.stock < qty) return res.status(409).json({ error: `Sản phẩm “${product.name}” chỉ còn ${product.stock} sản phẩm.` });
    normalizedItems.push({ product, quantity: qty });
  }
  normalizedItems.forEach(({ product, quantity }) => { product.stock -= quantity; });
  const groups = new Map();
  normalizedItems.forEach(({ product, quantity }) => {
    if (!groups.has(product.sellerId)) groups.set(product.sellerId, []);
    groups.get(product.sellerId).push({ product, quantity });
  });
  const createdOrders = [];
  for (const [, lines] of groups) {
    const order = {
      id: makeId('ord_'),
      buyerId: req.user.id,
      buyerName: String(receiverName).trim().slice(0, 100),
      buyerPhone: String(phone).trim().slice(0, 24),
      address: String(address).trim().slice(0, 300),
      note: String(note || '').trim().slice(0, 500),
      items: lines.map(({ product, quantity }) => ({ productId: product.id, sellerId: product.sellerId, sellerName: product.sellerName, name: product.name, image: product.image, price: product.price, quantity, subtotal: product.price * quantity, sellerPhone: product.phone })),
      total: lines.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
      status: 'Mới đặt',
      paymentMethod: 'Thanh toán khi nhận hàng (COD)',
      createdAt: new Date().toISOString()
    };
    store.orders.push(order);
    createdOrders.push(order);
  }
  writeStore(store);
  res.status(201).json({ orders: createdOrders.map((order) => ({ id: order.id, total: order.total, status: order.status, createdAt: order.createdAt })), order: { id: createdOrders[0].id, total: createdOrders.reduce((sum, order) => sum + order.total, 0), status: 'Mới đặt', createdAt: createdOrders[0].createdAt } });
});

app.get('/api/orders', requireAuth, (req, res) => {
  const store = readStore();
  const orders = store.orders.filter((order) => order.buyerId === req.user.id || (req.user.role === 'seller' && order.items.some((item) => item.sellerId === req.user.id)))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ orders: orders.map((order) => ({
    ...order,
    sellerView: order.buyerId !== req.user.id,
    items: order.items.filter((item) => order.buyerId === req.user.id || item.sellerId === req.user.id)
  })) });
});

app.patch('/api/orders/:id/status', requireSeller, (req, res) => {
  const allowed = ['Đang chuẩn bị', 'Đang giao', 'Hoàn tất', 'Đã hủy'];
  const status = String((req.body || {}).status || '');
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Trạng thái đơn hàng không hợp lệ.' });
  const store = readStore();
  const order = store.orders.find((item) => item.id === req.params.id && item.items.some((line) => line.sellerId === req.user.id));
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
  order.status = status;
  order.updatedAt = new Date().toISOString();
  writeStore(store);
  res.json({ ok: true, status: order.status });
});

// Buyer-to-seller contact messages
app.post('/api/messages', optionalAuth, (req, res) => {
  const { productId, message, senderName, senderPhone } = req.body || {};
  if (!productId || !message || !senderName || !senderPhone) return res.status(400).json({ error: 'Vui lòng nhập nội dung, tên và số điện thoại liên hệ.' });
  const store = readStore();
  const product = store.products.find((item) => item.id === productId);
  if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
  const entry = {
    id: makeId('msg_'), productId, productName: product.name,
    sellerId: product.sellerId, sellerName: product.sellerName,
    senderId: req.user ? req.user.id : null,
    senderName: String(senderName).trim().slice(0, 80),
    senderPhone: String(senderPhone).trim().slice(0, 24),
    message: String(message).trim().slice(0, 1000),
    createdAt: new Date().toISOString()
  };
  store.messages.push(entry);
  writeStore(store);
  res.status(201).json({ ok: true, message: 'Đã ghi nhận lời nhắn. Người bán sẽ liên hệ theo thông tin bạn cung cấp.' });
});

app.get('/api/seller/messages', requireSeller, (req, res) => {
  const store = readStore();
  const messages = store.messages.filter((item) => item.sellerId === req.user.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ messages });
});

// Friendly fallback + errors
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Không tìm thấy API.' });
  res.sendFile(path.join(ROOT, 'public', 'index.html'));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'Ảnh tối đa 5 MB.' : 'Không thể tải ảnh lên.';
    return res.status(400).json({ error: message });
  }
  res.status(400).json({ error: error.message || 'Đã xảy ra lỗi. Vui lòng thử lại.' });
});

app.listen(PORT, () => {
  console.log(`MediMarket đang chạy tại http://localhost:${PORT}`);
  if (JWT_SECRET.startsWith('dev-only')) console.warn('CẢNH BÁO: Hãy đặt JWT_SECRET riêng trước khi triển khai website công khai.');
});
