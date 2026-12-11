const STORAGE_KEY = "planora_books";

// Load saved books from LocalStorage
function loadBooks() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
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
    status: book.status || "Want to Read",
    cover: book.cover || ""
  };

  books.push(newBook);
  return saveBooks(books);
}

// Update an existing book directly in the shared array and return true/false
function updateBook(id, updatedFields) {
  const index = books.findIndex((book) => book.id === id);
  if (index === -1 || !updatedFields) {
    return false;
  }

  books[index] = {
    ...books[index],
    ...updatedFields,
    id: books[index].id
  };

  return saveBooks(books);
}

// Delete a book directly from the shared array and return true/false
function deleteBook(id) {
  const index = books.findIndex((book) => book.id === id);
  if (index === -1) {
    return false;
  }

  books.splice(index, 1);
  return saveBooks(books);
}

// Expose window.PlanoraStorage interface for app.js
window.PlanoraStorage = {
  books,
  loadBooks,
  saveBooks,
  addBook,
  updateBook,
  deleteBook
};