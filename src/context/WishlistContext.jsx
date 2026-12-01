/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { useProducts } from "./ProductContext";
import { api } from "../lib/api";

const WishlistContext = createContext(null);
const STORAGE_KEY = "singha-wishlist";
const isProductObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id));

const readWishlist = (storageKey) => {
  try {
    const raw = localStorage.getItem(storageKey);
    const items = raw ? JSON.parse(raw) : [];
    return Array.isArray(items) ? items.filter((item) => item?.id != null) : [];
  } catch {
    return [];
  }
};

const writeWishlist = (storageKey, items) => {
  localStorage.setItem(storageKey, JSON.stringify(items));
};

const mergeWishlist = (serverIds, localItems, products) => {
  const productsById = new Map(
    products.map((product) => [String(product.id), product])
  );
  const localItemsById = new Map(
    localItems.map((item) => [String(item.id), item])
  );
  const productIds = [
    ...new Set([
      ...serverIds.map(String),
      ...localItems.map((item) => String(item.id)),
    ]),
  ];

  return productIds.map(
    (id) => productsById.get(id) || localItemsById.get(id) || { id }
  );
};

const WishlistStateProvider = ({
  children,
  isLoggedIn,
  token,
  userId,
  storageKey,
}) => {
  const [items, setItems] = useState(() => readWishlist(storageKey));
  const [syncedToken, setSyncedToken] = useState(null);
  const [syncError, setSyncError] = useState("");
  const wishlistSaveQueue = useRef(Promise.resolve());
  const { products, productsLoading } = useProducts();
  const serverSyncReady = Boolean(
    isLoggedIn && token && syncedToken === token
  );

  useEffect(() => {
    if (!isLoggedIn || !token || !userId || productsLoading) {
      return undefined;
    }

    let active = true;
    const synchronizeWishlist = async () => {
      try {
        const { data } = await api.get("/users/wishlist");
        if (!Array.isArray(data?.productIds)) {
          throw new Error("The server returned an invalid wishlist.");
        }

        if (!active) return;
        const localItems = readWishlist(storageKey);
        const mergedItems = mergeWishlist(
          data.productIds,
          localItems,
          products
        );

        writeWishlist(storageKey, mergedItems);
        setItems(mergedItems);
        setSyncError("");
        setSyncedToken(token);
      } catch {
        if (active) {
          const localItems = readWishlist(storageKey);
          const mergedItems = mergeWishlist([], localItems, products);
          writeWishlist(storageKey, mergedItems);
          setItems(mergedItems);
          setSyncError(
            "Your wishlist could not sync. Restock email alerts may not work."
          );
        }
      }
    };

    synchronizeWishlist();
    return () => {
      active = false;
    };
  }, [isLoggedIn, token, userId, storageKey, productsLoading, products]);

  useEffect(() => {
    if (!serverSyncReady) return;

    const allProductIds = items.map((item) => String(item.id));
    const productIds = allProductIds.filter(isProductObjectId);
    wishlistSaveQueue.current = wishlistSaveQueue.current
      .then(() => api.put("/users/wishlist", { productIds }))
      .then(({ data }) => {
        const savedIds = Array.isArray(data?.productIds)
          ? data.productIds.map(String)
          : [];
        const hasUnsyncedItems =
          productIds.length !== allProductIds.length ||
          savedIds.length !== productIds.length;
        setSyncError(
          hasUnsyncedItems
            ? "Some saved pieces could not be synced for restock email alerts."
            : ""
        );
      })
      .catch(() => {
        setSyncError(
          "Your wishlist could not sync. Restock email alerts may not work."
        );
      });
  }, [items, serverSyncReady]);

  const toggleItem = useCallback((product) => {
    setItems((currentItems) => {
      const exists = currentItems.some((item) => item.id === product.id);
      const next = exists
        ? currentItems.filter((item) => item.id !== product.id)
        : [...currentItems, { ...product }];

      writeWishlist(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const removeItem = useCallback((id) => {
    setItems((currentItems) => {
      const next = currentItems.filter((item) => item.id !== id);
      writeWishlist(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const isSaved = useCallback(
    (id) => items.some((item) => item.id === id),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      toggleItem,
      removeItem,
      isSaved,
      count: items.length,
      syncError: isLoggedIn ? syncError : "",
      isLoggedIn,
    }),
    [items, toggleItem, removeItem, isSaved, syncError, isLoggedIn]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
};

export const WishlistProvider = ({ children }) => {
  const { isLoggedIn, token, user } = useAuth();
  const userId = isLoggedIn ? String(user?.id || user?._id || "") : "";
  const storageKey = userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;

  return (
    <WishlistStateProvider
      key={storageKey}
      isLoggedIn={isLoggedIn}
      token={token}
      userId={userId}
      storageKey={storageKey}
    >
      {children}
    </WishlistStateProvider>
  );
};

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used within WishlistProvider");
  return ctx;
};
