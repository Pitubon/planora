const STORAGE_KEY = "planora_books";
const ASSET_DB_NAME = "planora_assets";
const ASSET_STORE_NAME = "bookAssets";

// Uploaded cover images belong in IndexedDB, not LocalStorage.
function openAssetDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("This browser does not support IndexedDB."));
      return;
    }

    const request = indexedDB.open(ASSET_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(ASSET_STORE_NAME)) {
        database.createObjectStore(ASSET_STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open browser file storage."));
  });
}

function saveBookAsset(bookId, assetType, blob, fileName = "") {
  return openAssetDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(ASSET_STORE_NAME, "readwrite");
    transaction.objectStore(ASSET_STORE_NAME).put({
      key: `${bookId}:${assetType}`,
      bookId: String(bookId),
      assetType,
      fileName,
      blob
    });
    transaction.oncomplete = () => { database.close(); resolve(true); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error("Could not save the file.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error("File storage was interrupted.")); };
  }));
}

function getBookAsset(bookId, assetType) {
  return openAssetDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(ASSET_STORE_NAME, "readonly");
    const request = transaction.objectStore(ASSET_STORE_NAME).get(`${bookId}:${assetType}`);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("Could not read the saved file."));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error("Could not read browser file storage.")); };
  }));
}

function deleteBookAsset(bookId, assetType) {
  return openAssetDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(ASSET_STORE_NAME, "readwrite");
    transaction.objectStore(ASSET_STORE_NAME).delete(`${bookId}:${assetType}`);
    transaction.oncomplete = () => { database.close(); resolve(true); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error("Could not remove the saved file.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error("File removal was interrupted.")); };
  }));
}

// Move covers created by the earlier LocalStorage upload flow into IndexedDB.
async function migrateLegacyCovers() {
  for (const book of [...books]) {
    if (book.coverStored || !/^data:image\/(jpeg|png|webp|gif|svg\+xml);base64,/i.test(book.cover || "")) continue;
    try {
      const response = await fetch(book.cover);
      const coverBlob = await response.blob();
      await saveBookAsset(book.id, "cover", coverBlob, "saved-cover");
      if (!updateBook(book.id, { cover: "", coverStored: true })) {
        await deleteBookAsset(book.id, "cover");
      }
    } catch (error) {
      console.warn(`Could not move the saved cover for "${book.title}" to IndexedDB:`, error);
    }
  }
}

// Load saved books from LocalStorage
function loadBooks() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    const savedBooks = data ? JSON.parse(data) : [];
    return Array.isArray(savedBooks) ? savedBooks : [];
  } catch (error) {
    console.error("Failed to load books from LocalStorage:", error);
    return [];
  }
}

// Save the books array to LocalStorage
function saveBooks(booksArray = books) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(booksArray));
    return true;
  } catch (error) {
    console.error("Failed to save books to LocalStorage:", error);
    return false;
  }
}

// Shared books array, already loaded from LocalStorage
const books = loadBooks();

// Add a new book and return true/false
function addBook(book) {
  if (!book || !book.title || !book.author) {
    return false;
  }

  const newBook = {
    id: book.id || Date.now().toString(),
    title: book.title,
    author: book.author,
    genre: book.genre || "",
    totalPages: Number(book.totalPages) || 0,
    currentPage: Number(book.currentPage) || 0,
    status: book.status || "Want to Read", // "Want to Read", "Currently Reading", or "Completed"
    cover: book.cover || "",
    coverStored: Boolean(book.coverStored)
  };

  books.push(newBook);
  if (saveBooks(books)) return true;
  books.pop();
  return false;
}

// Update an existing book directly in the shared array and return true/false
function updateBook(id, updatedFields) {
  const index = books.findIndex((book) => book.id === id);
  if (index === -1 || !updatedFields) {
    return false;
  }

  const previousBook = books[index];
  books[index] = {
    ...books[index],
    ...updatedFields,
    id: books[index].id // Preserve original ID
  };

  if (saveBooks(books)) return true;
  books[index] = previousBook;
  return false;
}

// Delete a book directly from LocalStorage-backed books and return true/false
function deleteBook(id) {
  const index = books.findIndex((book) => book.id === id);
  if (index === -1) {
    return false;
  }

  const [removedBook] = books.splice(index, 1);
  if (saveBooks(books)) return true;
  books.splice(index, 0, removedBook);
  return false;
}

window.PlanoraStorage = {
  books,
  loadBooks,
  saveBooks,
  addBook,
  updateBook,
  deleteBook,
  saveBookAsset,
  getBookAsset,
  deleteBookAsset,
  migrateLegacyCovers
};
