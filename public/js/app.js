const state = {
  user: null,
  products: [],
  category: 'Tất cả',
  query: '',
  sort: 'latest',
  cart: loadCart(),
  contactProduct: null,
  editingProductId: null,
  favorites: new Set(JSON.parse(localStorage.getItem('medimarket_favorites') || '[]'))
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const money = (amount) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(amount || 0));
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const dateLabel = (value) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function loadCart() {
  try { return JSON.parse(localStorage.getItem('medimarket_cart') || '[]'); }
  catch (_error) { return []; }
}
function saveCart() {
  localStorage.setItem('medimarket_cart', JSON.stringify(state.cart));
  renderCartCount();
}
function toast(message, type = 'success') {
  const toastEl = document.createElement('div');
  toastEl.className = `toast ${type === 'error' ? 'error' : ''}`;
  toastEl.textContent = message;
  $('#toastRegion').appendChild(toastEl);
  window.setTimeout(() => toastEl.remove(), 3600);
}
async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Có lỗi xảy ra. Vui lòng thử lại.');
  return data;
}
function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (!$('.modal-backdrop.open') && !$('#cartDrawer').classList.contains('open')) document.body.style.overflow = '';
}
function closeAllModals() {
  $$('.modal-backdrop.open').forEach((modal) => closeModal(modal.id));
}
function openCart() {
  $('#cartBackdrop').classList.add('open');
  $('#cartDrawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderCart();
}
function closeCart() {
  $('#cartBackdrop').classList.remove('open');
  $('#cartDrawer').classList.remove('open');
  if (!$('.modal-backdrop.open')) document.body.style.overflow = '';
}

async function loadUser() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
  } catch (_error) {
    state.user = null;
  }
  updateAccountButton();
}
function updateAccountButton() {
  $('#accountLabel').textContent = state.user ? (state.user.name.split(' ')[0] || 'Tài khoản') : 'Tài khoản';
  $('#accountButton .avatar-mini').textContent = state.user ? state.user.name.trim().charAt(0).toUpperCase() : '●';
}
function setAuthTab(tab) {
  $$('.auth-tab').forEach((button) => button.classList.toggle('active', button.dataset.authTab === tab));
  $('#loginForm').classList.toggle('hidden', tab !== 'login');
  $('#registerForm').classList.toggle('hidden', tab !== 'register');
  $('#accountTabs').classList.remove('hidden');
  $('#accountLoggedIn').classList.add('hidden');
  $('#accountModalTitle').textContent = tab === 'login' ? 'Chào mừng bạn' : 'Tạo tài khoản mới';
}
async function openAccount() {
  await loadUser();
  if (state.user) {
    $('#accountTabs').classList.add('hidden');
    $('#loginForm').classList.add('hidden');
    $('#registerForm').classList.add('hidden');
    $('#accountLoggedIn').classList.remove('hidden');
    $('#accountModalTitle').textContent = 'Tài khoản của bạn';
    $('#loggedName').textContent = state.user.name;
    $('#loggedMeta').textContent = `${state.user.email} · ${state.user.role === 'seller' ? (state.user.storeName || 'Người bán') : 'Người mua'}`;
    $('#myListingsButton').classList.toggle('hidden', state.user.role !== 'seller');
    $('#becomeSellerButton').classList.toggle('hidden', state.user.role === 'seller');
  } else {
    setAuthTab('login');
  }
  openModal('accountModal');
}

function renderProducts() {
  const grid = $('#productGrid');
  const products = state.products;
  $('#resultLabel').textContent = `${products.length} sản phẩm phù hợp`;
  $('#emptyState').classList.toggle('hidden', products.length > 0);
  grid.classList.toggle('hidden', products.length === 0);
  grid.innerHTML = products.map((product) => {
    const favorite = state.favorites.has(product.id);
    return `<article class="product-card">
      <div class="product-image-wrap"><img src="${escapeHtml(product.image || '/assets/product-firstaid.svg')}" alt="${escapeHtml(product.name)}" loading="lazy" onerror="this.src='/assets/product-firstaid.svg'"><span class="product-tag">${escapeHtml(product.condition || 'Sản phẩm y khoa')}</span><button class="favorite-button ${favorite ? 'active' : ''}" data-favorite="${escapeHtml(product.id)}" aria-label="Lưu sản phẩm">${favorite ? '♥' : '♡'}</button></div>
      <div class="product-info"><div class="product-category">${escapeHtml(product.category)}</div><h3 class="product-name">${escapeHtml(product.name)}</h3><div class="product-seller"><span class="seller-tick">✓</span><span>${escapeHtml(product.sellerName || 'Người bán')}</span></div><div class="product-meta"><strong class="product-price">${money(product.price)}</strong><span class="product-stock">Còn ${Number(product.stock)} sản phẩm</span></div><div class="product-actions"><button class="add-cart-button" data-buy="${escapeHtml(product.id)}">Mua ngay</button><button class="contact-button" data-contact="${escapeHtml(product.id)}">Liên hệ</button></div></div>
    </article>`;
  }).join('');
}
async function loadProducts() {
  const params = new URLSearchParams();
  if (state.query) params.set('q', state.query);
  if (state.category !== 'Tất cả') params.set('category', state.category);
  if (state.sort) params.set('sort', state.sort);
  $('#resultLabel').textContent = 'Đang tải sản phẩm...';
  try {
    const data = await api(`/api/products?${params.toString()}`);
    state.products = data.products || [];
    renderProducts();
  } catch (error) {
    $('#resultLabel').textContent = 'Không thể tải sản phẩm';
    toast(error.message, 'error');
  }
}
function setCategory(category) {
  state.category = category;
  $$('.category-card').forEach((card) => card.classList.toggle('active', card.dataset.category === category));
  loadProducts();
  $('#products').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function addToCart(productId, openDrawer = false) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return;
  const existing = state.cart.find((item) => item.productId === productId);
  if (existing) existing.quantity = Math.min(existing.quantity + 1, Number(product.stock));
  else state.cart.push({ productId, quantity: 1 });
  saveCart();
  toast(`Đã thêm “${product.name}” vào giỏ hàng.`);
  if (openDrawer) openCart();
}
function cartProducts() {
  return state.cart.map((item) => {
    const product = state.products.find((p) => p.id === item.productId);
    return product ? { ...item, product, quantity: Math.min(item.quantity, Number(product.stock)) } : null;
  }).filter(Boolean);
}
function renderCartCount() {
  const count = state.cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  $('#cartCount').textContent = count > 99 ? '99+' : String(count);
  $('#drawerCartCount').textContent = `(${count})`;
}
function renderCart() {
  const items = cartProducts();
  const total = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  $('#cartSubtotal').textContent = money(total);
  $('#cartItems').innerHTML = items.length ? items.map(({ product, quantity }) => `<div class="cart-line"><img src="${escapeHtml(product.image)}" alt="" onerror="this.src='/assets/product-firstaid.svg'"><div><h4>${escapeHtml(product.name)}</h4><small>${escapeHtml(product.sellerName)}</small><strong>${money(product.price)}</strong></div><div class="cart-line-actions"><div class="quantity-control"><button data-qty="-1" data-id="${escapeHtml(product.id)}" aria-label="Giảm">−</button><span>${quantity}</span><button data-qty="1" data-id="${escapeHtml(product.id)}" aria-label="Tăng">＋</button></div><button class="remove-cart" data-remove-cart="${escapeHtml(product.id)}">Xóa</button></div></div>`).join('') : '<div class="cart-empty"><span>♧</span><strong>Giỏ hàng đang trống</strong><small>Thêm sản phẩm bạn quan tâm để bắt đầu.</small></div>';
  $('#checkoutButton').disabled = items.length === 0;
  $('#checkoutButton').style.opacity = items.length ? '1' : '.5';
}
function changeQuantity(productId, delta) {
  const item = state.cart.find((entry) => entry.productId === productId);
  const product = state.products.find((entry) => entry.id === productId);
  if (!item || !product) return;
  item.quantity += delta;
  if (item.quantity <= 0) state.cart = state.cart.filter((entry) => entry.productId !== productId);
  else item.quantity = Math.min(item.quantity, Number(product.stock));
  saveCart(); renderCart();
}

function openContact(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return;
  state.contactProduct = product;
  $('#contactProductId').value = product.id;
  $('#contactProductName').textContent = `Sản phẩm: ${product.name}`;
  $('#contactSellerName').textContent = product.sellerName || 'Người bán';
  const callButton = $('#contactCallButton');
  if (product.phone) {
    callButton.href = `tel:${product.phone.replace(/[^+\d]/g, '')}`;
    callButton.classList.remove('hidden');
    callButton.textContent = `☎ Gọi người bán · ${product.phone}`;
  } else {
    callButton.href = '#';
    callButton.classList.add('hidden');
  }
  $('#contactSenderName').value = state.user?.name || '';
  $('#contactSenderPhone').value = state.user?.phone || '';
  openModal('contactModal');
}

function clearProductForm() {
  $('#productForm').reset();
  $('#editingProductId').value = '';
  state.editingProductId = null;
  $('#sellModalTitle').textContent = 'Đăng sản phẩm mới';
  $('#imagePreview').src = '';
  $('#imagePreview').classList.add('hidden');
  $('#removeImageButton').classList.add('hidden');
  $('#removeImageButton').textContent = 'Xóa ảnh';
  $('#imagePickButton').classList.remove('hidden');
}
async function openSellModal(product = null) {
  await loadUser();
  if (!state.user) {
    closeAllModals();
    setAuthTab('register');
    openModal('accountModal');
    toast('Hãy tạo tài khoản và chọn loại “Người bán / Nhà cung cấp” để đăng sản phẩm.');
    return;
  }
  if (state.user.role !== 'seller') {
    const storeName = window.prompt('Nhập tên gian hàng / cơ sở y tế để mở chức năng người bán:');
    if (storeName === null) return;
    try {
      const data = await api('/api/auth/become-seller', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storeName }) });
      state.user = data.user; updateAccountButton();
      toast('Đã tạo gian hàng người bán. Bạn có thể đăng sản phẩm.');
    } catch (error) { toast(error.message, 'error'); return; }
  }
  clearProductForm();
  if (product) {
    state.editingProductId = product.id;
    $('#editingProductId').value = product.id;
    $('#sellModalTitle').textContent = 'Chỉnh sửa sản phẩm';
    const form = $('#productForm');
    ['name', 'category', 'price', 'stock', 'condition', 'description', 'phone'].forEach((key) => { if (form.elements[key]) form.elements[key].value = product[key] ?? ''; });
    $('#imagePreview').src = product.image;
    $('#imagePreview').classList.remove('hidden');
    $('#imagePickButton').classList.add('hidden');
    $('#removeImageButton').classList.remove('hidden');
    $('#removeImageButton').textContent = 'Đổi ảnh';
  }
  openModal('sellModal');
}

async function openOrders() {
  await loadUser();
  if (!state.user) {
    closeAllModals();
    setAuthTab('login'); openModal('accountModal');
    toast('Vui lòng đăng nhập để xem đơn hàng.');
    return;
  }
  $('#ordersTitle').textContent = 'Đơn hàng của bạn';
  $('#ordersContent').innerHTML = '<div class="orders-empty">Đang tải đơn hàng...</div>';
  openModal('ordersModal');
  try {
    const data = await api('/api/orders');
    const orders = data.orders || [];
    if (!orders.length) {
      $('#ordersContent').innerHTML = '<div class="orders-empty">Bạn chưa có đơn hàng nào.</div>';
      return;
    }
    $('#ordersContent').innerHTML = orders.map((order) => `<article class="order-card"><div class="order-card-header"><div><strong>Mã đơn: ${escapeHtml(order.id.slice(-10).toUpperCase())}</strong><div class="order-date">${dateLabel(order.createdAt)}${order.sellerView ? ' · Đơn đến gian hàng' : ' · Đơn mua'}</div></div><span class="order-status">${escapeHtml(order.status)}</span></div>${order.items.map((item) => `<div class="order-line"><img src="${escapeHtml(item.image)}" alt="" onerror="this.src='/assets/product-firstaid.svg'"><div><strong>${escapeHtml(item.name)}</strong><small>${item.quantity} × ${money(item.price)} · ${escapeHtml(item.sellerName || '')}</small></div></div>`).join('')}<div class="order-total"><span>${order.sellerView ? 'Tổng sản phẩm của gian hàng' : 'Tổng đơn hàng'} · ${escapeHtml(order.paymentMethod || 'COD')}</span><strong>${money(order.sellerView ? order.items.reduce((sum, item) => sum + item.subtotal, 0) : order.total)}</strong></div>${order.sellerView ? `<div class="order-seller-tools"><small>Điều chỉnh trạng thái đơn</small><select data-order-status="${escapeHtml(order.id)}"><option ${order.status === 'Mới đặt' ? 'selected' : ''} disabled>Mới đặt</option>${['Đang chuẩn bị', 'Đang giao', 'Hoàn tất', 'Đã hủy'].map((status) => `<option ${order.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></div>` : `<div class="order-seller-tools"><small>Người bán sẽ liên hệ để xác nhận đơn.</small></div>`}</article>`).join('');
  } catch (error) { $('#ordersContent').innerHTML = `<div class="orders-empty">${escapeHtml(error.message)}</div>`; }
}
async function openMyListings() {
  await loadUser();
  if (!state.user || state.user.role !== 'seller') return toast('Chức năng dành cho tài khoản người bán.', 'error');
  $('#ordersTitle').textContent = 'Quản lý sản phẩm';
  $('#ordersContent').innerHTML = '<div class="orders-empty">Đang tải sản phẩm...</div>';
  openModal('ordersModal');
  try {
    const data = await api('/api/products/mine');
    const products = data.products || [];
    if (!products.length) {
      $('#ordersContent').innerHTML = '<div class="orders-empty">Gian hàng chưa có sản phẩm. Hãy đăng sản phẩm đầu tiên.</div>';
      return;
    }
    $('#ordersContent').innerHTML = products.map((product) => `<article class="order-card listing-card"><div class="order-line"><img src="${escapeHtml(product.image)}" alt="" onerror="this.src='/assets/product-firstaid.svg'"><div><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.category)} · ${Number(product.stock)} sản phẩm · ${money(product.price)}</small><small>${product.active ? 'Đang hiển thị' : 'Đã ẩn / hết hàng'}</small></div></div><div class="order-seller-tools"><small>Cập nhật: ${dateLabel(product.createdAt)}</small><div class="listing-actions"><button class="button button-outline button-small" data-edit-product="${escapeHtml(product.id)}">Chỉnh sửa</button><button class="button button-quiet button-small" data-delete-product="${escapeHtml(product.id)}">Ẩn sản phẩm</button></div></div></article>`).join('') + '<button id="addAnotherProduct" class="button button-primary button-full">＋ Đăng thêm sản phẩm</button>';
  } catch (error) { $('#ordersContent').innerHTML = `<div class="orders-empty">${escapeHtml(error.message)}</div>`; }
}

// Search and category controls
$('#searchForm').addEventListener('submit', (event) => {
  event.preventDefault(); state.query = $('#searchInput').value.trim(); loadProducts(); $('#products').scrollIntoView({ behavior: 'smooth' });
});
$('#sortSelect').addEventListener('change', (event) => { state.sort = event.target.value; loadProducts(); });
$('#categoryGrid').addEventListener('click', (event) => {
  const button = event.target.closest('[data-category]');
  if (button) setCategory(button.dataset.category);
});
$('#clearFiltersButton').addEventListener('click', () => {
  state.query = ''; state.category = 'Tất cả'; state.sort = 'latest';
  $('#searchInput').value = ''; $('#sortSelect').value = 'latest';
  $$('.category-card').forEach((card) => card.classList.toggle('active', card.dataset.category === 'Tất cả'));
  loadProducts();
});
$('#productGrid').addEventListener('click', (event) => {
  const buy = event.target.closest('[data-buy]');
  const contact = event.target.closest('[data-contact]');
  const favorite = event.target.closest('[data-favorite]');
  if (buy) addToCart(buy.dataset.buy, true);
  if (contact) openContact(contact.dataset.contact);
  if (favorite) {
    const id = favorite.dataset.favorite;
    if (state.favorites.has(id)) state.favorites.delete(id); else state.favorites.add(id);
    localStorage.setItem('medimarket_favorites', JSON.stringify([...state.favorites]));
    favorite.classList.toggle('active', state.favorites.has(id)); favorite.textContent = state.favorites.has(id) ? '♥' : '♡';
  }
});

// Main navigation
$('#accountButton').addEventListener('click', openAccount);
$('#cartButton').addEventListener('click', openCart);
$('#closeCart').addEventListener('click', closeCart);
$('#cartBackdrop').addEventListener('click', closeCart);
$('#ordersShortcut').addEventListener('click', openOrders);
$('#footerOrdersButton').addEventListener('click', openOrders);
['sellNavButton', 'heroSellButton', 'listProductButton', 'bannerSellButton', 'footerSellButton'].forEach((id) => document.getElementById(id).addEventListener('click', () => openSellModal()));
$('#cartItems').addEventListener('click', (event) => {
  const quantityButton = event.target.closest('[data-qty]');
  const removeButton = event.target.closest('[data-remove-cart]');
  if (quantityButton) changeQuantity(quantityButton.dataset.id, Number(quantityButton.dataset.qty));
  if (removeButton) { state.cart = state.cart.filter((item) => item.productId !== removeButton.dataset.removeCart); saveCart(); renderCart(); }
});
$('#checkoutButton').addEventListener('click', async () => {
  const items = cartProducts();
  if (!items.length) return;
  await loadUser();
  if (!state.user) { closeCart(); setAuthTab('login'); openModal('accountModal'); toast('Đăng nhập hoặc tạo tài khoản trước khi đặt hàng.'); return; }
  $('#checkoutName').value = state.user.name || '';
  $('#checkoutPhone').value = state.user.phone || '';
  $('#checkoutTotal').textContent = money(items.reduce((sum, item) => sum + item.product.price * item.quantity, 0));
  closeCart(); openModal('checkoutModal');
});

// Account forms
$$('[data-auth-tab]').forEach((button) => button.addEventListener('click', () => setAuthTab(button.dataset.authTab)));
$('#registerRole').addEventListener('change', (event) => $('#storeNameField').classList.toggle('hidden', event.target.value !== 'seller'));
$('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const data = await api('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form.entries())) });
    state.user = data.user; updateAccountButton(); closeModal('accountModal'); toast(`Xin chào ${state.user.name}!`);
  } catch (error) { toast(error.message, 'error'); }
});
$('#registerForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const data = await api('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form.entries())) });
    state.user = data.user; updateAccountButton(); closeModal('accountModal'); toast('Tạo tài khoản thành công!');
  } catch (error) { toast(error.message, 'error'); }
});
$('#logoutButton').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch (_error) { /* Continue local sign-out. */ }
  state.user = null; updateAccountButton(); closeModal('accountModal'); toast('Bạn đã đăng xuất.');
});
$('#myOrdersButton').addEventListener('click', () => { closeModal('accountModal'); openOrders(); });
$('#myListingsButton').addEventListener('click', () => { closeModal('accountModal'); openMyListings(); });
$('#becomeSellerButton').addEventListener('click', async () => {
  const storeName = window.prompt('Tên gian hàng / cơ sở y tế của bạn:');
  if (storeName === null) return;
  try {
    const data = await api('/api/auth/become-seller', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storeName }) });
    state.user = data.user; updateAccountButton(); toast('Đã mở gian hàng người bán.'); await openAccount();
  } catch (error) { toast(error.message, 'error'); }
});

// Product image upload and form
$('#imagePickButton').addEventListener('click', () => $('#productImage').click());
$('#productImage').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) { toast('Ảnh cần đúng định dạng và có dung lượng tối đa 5 MB.', 'error'); event.target.value = ''; return; }
  $('#imagePreview').src = URL.createObjectURL(file);
  $('#imagePreview').classList.remove('hidden'); $('#imagePickButton').classList.add('hidden'); $('#removeImageButton').classList.remove('hidden');
});
$('#removeImageButton').addEventListener('click', () => {
  if (state.editingProductId) { $('#productImage').click(); return; }
  $('#productImage').value = ''; $('#imagePreview').src = ''; $('#imagePreview').classList.add('hidden'); $('#removeImageButton').classList.add('hidden'); $('#imagePickButton').classList.remove('hidden');
});
$('#productForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const id = state.editingProductId;
  try {
    await api(id ? `/api/products/${encodeURIComponent(id)}` : '/api/products', { method: id ? 'PATCH' : 'POST', body: formData });
    closeModal('sellModal'); clearProductForm(); toast(id ? 'Đã cập nhật sản phẩm.' : 'Đăng sản phẩm thành công!');
    await loadProducts();
  } catch (error) { toast(error.message, 'error'); }
});

// Contact form
$('#contactForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
  try {
    const data = await api('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    closeModal('contactModal'); event.currentTarget.reset(); toast(data.message || 'Đã gửi lời nhắn.');
  } catch (error) { toast(error.message, 'error'); }
});

// Checkout
$('#checkoutForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.currentTarget).entries());
  const items = cartProducts().map((item) => ({ productId: item.productId, quantity: item.quantity }));
  try {
    const data = await api('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, items }) });
    state.cart = []; saveCart(); closeModal('checkoutModal'); event.currentTarget.reset();
    const createdCount = data.orders?.length || 1;
    toast(createdCount > 1 ? `Đặt hàng thành công. Hệ thống đã tách thành ${createdCount} đơn theo từng người bán.` : `Đặt hàng thành công. Mã đơn: ${data.order.id.slice(-9).toUpperCase()}`);
    await loadProducts(); openOrders();
  } catch (error) { toast(error.message, 'error'); await loadProducts(); }
});

// Seller controls in the order / listing panel
$('#ordersContent').addEventListener('change', async (event) => {
  const select = event.target.closest('[data-order-status]');
  if (!select) return;
  try {
    await api(`/api/orders/${encodeURIComponent(select.dataset.orderStatus)}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: select.value }) });
    toast('Đã cập nhật trạng thái đơn hàng.');
  } catch (error) { toast(error.message, 'error'); openOrders(); }
});
$('#ordersContent').addEventListener('click', async (event) => {
  const edit = event.target.closest('[data-edit-product]');
  const remove = event.target.closest('[data-delete-product]');
  const add = event.target.closest('#addAnotherProduct');
  if (edit) {
    try {
      const data = await api('/api/products/mine');
      const product = data.products.find((item) => item.id === edit.dataset.editProduct);
      if (product) { closeModal('ordersModal'); await openSellModal(product); }
    } catch (error) { toast(error.message, 'error'); }
  }
  if (remove) {
    if (!window.confirm('Ẩn sản phẩm này khỏi gian hàng?')) return;
    try {
      await api(`/api/products/${encodeURIComponent(remove.dataset.deleteProduct)}`, { method: 'DELETE' });
      toast('Đã ẩn sản phẩm khỏi gian hàng.'); openMyListings(); loadProducts();
    } catch (error) { toast(error.message, 'error'); }
  }
  if (add) { closeModal('ordersModal'); openSellModal(); }
});

// Close interactions
$$('[data-close]').forEach((button) => button.addEventListener('click', () => closeModal(button.dataset.close)));
$$('.modal-backdrop').forEach((backdrop) => backdrop.addEventListener('click', (event) => { if (event.target === backdrop) closeModal(backdrop.id); }));
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { closeAllModals(); closeCart(); } });

// Initial render
renderCartCount();
loadUser().then(loadProducts);
