const STORAGE_KEY = "planora_books";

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
    cover: book.cover || ""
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
  deleteBook
};
