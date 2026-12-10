import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import api, {
  clearStoredSession,
  getApiErrorMessage,
  registerAuthHandlers,
} from '../utils/api';

const STORE_KEY = 'gaminggear-store';
const AUTH_KEY = 'gaminggear-auth';
const CART_KEY = 'gaminggear-cart';
const WISHLIST_KEY = 'gaminggear-wishlist';

const normalizeProduct = (rawProduct) => {
  if (!rawProduct || typeof rawProduct !== 'object') return null;
  const _id = String(rawProduct._id ?? rawProduct.id ?? '');
  if (!_id) return null;

  return {
    ...rawProduct,
    _id,
    name: rawProduct.name ?? '',
    brand: rawProduct.brand ?? '',
    category: rawProduct.category ?? '',
    price: Number(rawProduct.price ?? 0),
    originalPrice: Number(rawProduct.originalPrice ?? 0),
    stock: Number(rawProduct.stock ?? 0),
    images: Array.isArray(rawProduct.images) ? rawProduct.images : [],
    description: rawProduct.description ?? '',
    specs: rawProduct.specs || {},
  };
};

const normalizeCartItem = (rawItem) => {
  if (!rawItem || typeof rawItem !== 'object') return null;

  const productSource =
    rawItem.product && typeof rawItem.product === 'object' ? rawItem.product : rawItem;
  const product = normalizeProduct({
    ...productSource,
    _id: productSource?._id ?? rawItem.productId ?? rawItem._id,
  });

  if (!product) return null;

  const rawQty = Number(rawItem.qty ?? rawItem.quantity ?? 1);
  const qty = Number.isFinite(rawQty) && rawQty > 0 ? Math.floor(rawQty) : 1;

  return {
    ...product,
    qty,
    quantity: qty,
  };
};

const normalizeCart = (items) =>
  Array.isArray(items) ? items.map(normalizeCartItem).filter(Boolean) : [];

const normalizeWishlist = (items) =>
  Array.isArray(items) ? items.map(normalizeProduct).filter(Boolean) : [];

const toApiCartItems = (items) =>
  (Array.isArray(items) ? items : [])
    .map((item) => ({
      product: String(item?.product?._id ?? item?.product ?? item?.productId ?? item?._id ?? ''),
      quantity: Math.floor(Number(item?.quantity ?? item?.qty ?? 0)),
    }))
    .filter((item) => item.product && Number.isFinite(item.quantity) && item.quantity > 0);

const multiKeyStorage = {
  getItem: (name) => {
    try {
      const raw = localStorage.getItem(name);
      const base = raw ? JSON.parse(raw) : { state: {}, version: 0 };
      const authRaw = localStorage.getItem(AUTH_KEY);
      const cartRaw = localStorage.getItem(CART_KEY);
      const wishlistRaw = localStorage.getItem(WISHLIST_KEY);

      const auth = authRaw ? JSON.parse(authRaw) : null;
      const cart = cartRaw ? JSON.parse(cartRaw) : base.state?.cart || [];
      const wishlist = wishlistRaw ? JSON.parse(wishlistRaw) : base.state?.wishlist || [];

      return JSON.stringify({
        ...base,
        state: {
          ...base.state,
          token: auth?.token ?? base.state?.token ?? null,
          user: auth?.user ?? base.state?.user ?? null,
          cart: normalizeCart(cart),
          wishlist: normalizeWishlist(wishlist),
        },
      });
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
      const parsed = JSON.parse(value);
      const state = parsed?.state || {};
      localStorage.setItem(
        AUTH_KEY,
        JSON.stringify({ user: state.user || null, token: state.token || null })
      );
      localStorage.setItem(CART_KEY, JSON.stringify(state.cart || []));
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(state.wishlist || []));
    } catch {
      // Ignore storage quota errors
    }
  },
  removeItem: (name) => {
    localStorage.removeItem(name);
    clearStoredSession();
    localStorage.removeItem('gaminggear-products');
    localStorage.removeItem('gaminggear-orders');
  },
};

const createStoreError = (error, fallback) => {
  const err = new Error(getApiErrorMessage(error, fallback));
  err.status = error?.response?.status;
  err.data = error?.response?.data;
  return err;
};

export const useStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      cart: [],
      wishlist: [],

      fetchCartAndWishlist: async () => {
        if (!get().token) {
          return { cart: get().cart, wishlist: get().wishlist };
        }

        const [cartRes, wishlistRes] = await Promise.all([
          api.get('/users/cart'),
          api.get('/users/wishlist'),
        ]);

        const cart = normalizeCart(cartRes.data?.cart);
        const wishlist = normalizeWishlist(wishlistRes.data?.wishlist);
        set({ cart, wishlist });
        return { cart, wishlist };
      },

      mergeGuestCart: async (guestItems) => {
        if (!get().token) return get().cart;

        const items = toApiCartItems(guestItems ?? get().cart);
        if (!items.length) return get().cart;

        const { data } = await api.post('/users/cart/merge', { items });
        const cart = normalizeCart(data?.cart);
        set({ cart });
        return cart;
      },

      login: async (email, password) => {
        const guestCart = get().cart || [];

        try {
          const { data } = await api.post('/auth/login', { email, password });
          set({ token: data.token, user: data.user });

          if (guestCart.length > 0) {
            await get().mergeGuestCart(guestCart);
          }

          const { cart, wishlist } = await get().fetchCartAndWishlist();

          return {
            success: true,
            message: data.message || 'Đăng nhập thành công',
            token: data.token,
            user: data.user,
            cart,
            wishlist,
          };
        } catch (error) {
          throw createStoreError(error, 'Đăng nhập thất bại');
        }
      },

      register: async (payload) => {
        const guestCart = get().cart || [];

        try {
          const { data } = await api.post('/auth/register', payload);
          set({ token: data.token, user: data.user });

          if (guestCart.length > 0) {
            await get().mergeGuestCart(guestCart);
          }

          const { cart, wishlist } = await get().fetchCartAndWishlist();

          return {
            success: true,
            message: data.message || 'Đăng ký tài khoản thành công',
            token: data.token,
            user: data.user,
            cart,
            wishlist,
          };
        } catch (error) {
          throw createStoreError(error, 'Đăng ký tài khoản thất bại');
        }
      },

      fetchProfile: async () => {
        if (!get().token) return null;
        try {
          const { data } = await api.get('/auth/profile');
          set({ user: data.user });
          return data.user;
        } catch (error) {
          throw createStoreError(error, 'Không thể tải thông tin tài khoản');
        }
      },

      updateProfile: async (updates) => {
        try {
          const { data } = await api.put('/auth/profile', updates);
          set({ user: data.user });
          return {
            success: true,
            message: data.message || 'Cập nhật hồ sơ thành công',
            user: data.user,
          };
        } catch (error) {
          throw createStoreError(error, 'Cập nhật hồ sơ thất bại');
        }
      },

      addToCart: async (product, qty = 1) => {
        const normalizedProduct = normalizeProduct(product);
        const addQty = Math.floor(Number(qty));

        if (
          !normalizedProduct ||
          normalizedProduct.stock <= 0 ||
          !Number.isFinite(addQty) ||
          addQty <= 0
        ) {
          return { success: false, message: 'Sản phẩm đã hết hàng' };
        }

        const { cart, token } = get();
        const existingItem = cart.find((item) => item._id === normalizedProduct._id);
        const currentQty = existingItem ? existingItem.qty : 0;
        const nextQty = currentQty + addQty;

        if (nextQty > normalizedProduct.stock) {
          return {
            success: false,
            message: `Số lượng vượt quá tồn kho (Còn ${normalizedProduct.stock} sản phẩm)`,
          };
        }

        if (token) {
          try {
            const { data } = await api.put('/users/cart', {
              product: normalizedProduct._id,
              quantity: nextQty,
            });
            const updatedCart = normalizeCart(data?.cart);
            set({ cart: updatedCart });
            return {
              success: true,
              message: data?.message || 'Đã thêm vào giỏ hàng',
              cart: updatedCart,
            };
          } catch (error) {
            return {
              success: false,
              message: getApiErrorMessage(error, 'Không thể thêm vào giỏ hàng'),
            };
          }
        }

        const nextItem = normalizeCartItem({ ...normalizedProduct, qty: nextQty });
        const updatedCart = existingItem
          ? cart.map((item) => (item._id === normalizedProduct._id ? nextItem : item))
          : [...cart, nextItem];

        set({ cart: updatedCart });
        return { success: true, message: 'Đã thêm vào giỏ hàng', cart: updatedCart };
      },

      updateCartQty: async (productId, qty) => {
        const id = String(productId || '');
        const nextQty = Math.floor(Number(qty));
        if (!id || !Number.isFinite(nextQty)) {
          return { success: false, message: 'Thông tin cập nhật giỏ hàng không hợp lệ' };
        }

        if (nextQty <= 0) {
          return get().removeFromCart(id);
        }

        const { cart, token } = get();
        const target = cart.find((item) => item._id === id);

        if (!target && !token) {
          return { success: false, message: 'Không tìm thấy sản phẩm trong giỏ hàng' };
        }

        if (target) {
          if (target.stock <= 0) {
            return { success: false, message: 'Sản phẩm đã hết hàng' };
          }
          if (nextQty > target.stock) {
            return {
              success: false,
              message: `Số lượng vượt quá tồn kho (Còn ${target.stock} sản phẩm)`,
            };
          }
        }

        if (token) {
          try {
            const { data } = await api.put('/users/cart', {
              product: id,
              quantity: nextQty,
            });
            const updatedCart = normalizeCart(data?.cart);
            set({ cart: updatedCart });
            return {
              success: true,
              message: data?.message || 'Cập nhật giỏ hàng thành công',
              cart: updatedCart,
            };
          } catch (error) {
            return {
              success: false,
              message: getApiErrorMessage(error, 'Không thể cập nhật số lượng'),
            };
          }
        }

        const updatedCart = cart.map((item) =>
          item._id === id ? { ...item, qty: nextQty, quantity: nextQty } : item
        );
        set({ cart: updatedCart });
        return { success: true, message: 'Cập nhật giỏ hàng thành công', cart: updatedCart };
      },

      removeFromCart: async (productId) => {
        const id = String(productId || '');
        if (!id) return { success: false, message: 'ID sản phẩm không hợp lệ' };

        const { cart, token } = get();

        if (token) {
          try {
            const { data } = await api.put('/users/cart', {
              product: id,
              quantity: 0,
            });
            const updatedCart = normalizeCart(data?.cart);
            set({ cart: updatedCart });
            return {
              success: true,
              message: data?.message || 'Đã xóa sản phẩm khỏi giỏ hàng',
              cart: updatedCart,
            };
          } catch (error) {
            return {
              success: false,
              message: getApiErrorMessage(error, 'Không thể xóa sản phẩm khỏi giỏ hàng'),
            };
          }
        }

        const updatedCart = cart.filter((item) => item._id !== id);
        set({ cart: updatedCart });
        return { success: true, message: 'Đã xóa sản phẩm khỏi giỏ hàng', cart: updatedCart };
      },

      clearCart: async () => {
        if (get().token) {
          try {
            await api.put('/users/cart', { items: [] });
          } catch (error) {
            return {
              success: false,
              message: getApiErrorMessage(error, 'Không thể xóa giỏ hàng'),
            };
          }
        }

        set({ cart: [] });
        return { success: true, cart: [] };
      },

      toggleWishlist: async (productOrId) => {
        const productId = String(
          typeof productOrId === 'string' ? productOrId : productOrId?._id ?? ''
        );

        if (!productId) {
          return { success: false, message: 'ID sản phẩm không hợp lệ' };
        }

        const { wishlist, token } = get();

        if (token) {
          try {
            const { data } = await api.post(`/users/wishlist/${productId}`);
            const updatedWishlist = normalizeWishlist(data?.wishlist);
            set({ wishlist: updatedWishlist });
            return {
              success: true,
              action: data?.action,
              isWishlisted: Boolean(data?.isWishlisted),
              message: data?.message || 'Cập nhật danh sách yêu thích thành công',
              wishlist: updatedWishlist,
            };
          } catch (error) {
            return {
              success: false,
              message: getApiErrorMessage(error, 'Không thể cập nhật danh sách yêu thích'),
            };
          }
        }

        const exists = wishlist.some((item) => item._id === productId);
        let updatedWishlist;

        if (exists) {
          updatedWishlist = wishlist.filter((item) => item._id !== productId);
        } else {
          const normalized = normalizeProduct(
            typeof productOrId === 'object' ? productOrId : { _id: productId }
          );
          updatedWishlist = normalized ? [...wishlist, normalized] : wishlist;
        }

        const action = exists ? 'removed' : 'added';
        set({ wishlist: updatedWishlist });
        return {
          success: true,
          action,
          isWishlisted: !exists,
          message:
            action === 'added'
              ? 'Đã thêm sản phẩm vào danh sách yêu thích'
              : 'Đã xóa sản phẩm khỏi danh sách yêu thích',
          wishlist: updatedWishlist,
        };
      },

      createOrder: async (orderData = {}) => {
        const rawPayment = String(orderData?.paymentMethod || 'COD').trim();
        const paymentMethod =
          rawPayment.toLowerCase() === 'bank'
            ? 'Bank'
            : rawPayment.toLowerCase() === 'cod'
              ? 'COD'
              : rawPayment;

        const items = toApiCartItems(orderData?.items ?? get().cart);

        const payload = {
          shippingAddress: {
            fullName: orderData?.shippingAddress?.fullName?.trim() || '',
            phone: orderData?.shippingAddress?.phone?.trim() || '',
            address: orderData?.shippingAddress?.address?.trim() || '',
          },
          paymentMethod,
          ...(items.length > 0 ? { items } : {}),
        };

        try {
          const { data } = await api.post('/orders', payload);
          set({ cart: [] });
          return {
            order: data.order,
            metrics: data.metrics,
          };
        } catch (error) {
          throw createStoreError(error, 'Đặt hàng thất bại');
        }
      },

      logout: () => {
        set({ token: null, user: null, cart: [], wishlist: [] });
        clearStoredSession();
      },
    }),
    {
      name: STORE_KEY,
      storage: createJSONStorage(() => multiKeyStorage),
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        cart: state.cart,
        wishlist: state.wishlist,
      }),
    }
  )
);

registerAuthHandlers({
  getToken: () => useStore.getState().token,
  onUnauthorized: () => useStore.getState().logout(),
});

export default useStore;
