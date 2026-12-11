/*
 * Planora's storage contract:
 * Storage can be provided as window.PlanoraStorage, or as the standalone
 * loadBooks/addBook/updateBook/deleteBook functions from js/storage.js.
 * In-memory storage is used until either interface is available.
 */
(() => {
    const form = document.querySelector("#bookForm");
    const bookList = document.querySelector("#bookList");
    const searchInput = document.querySelector("#searchInput");
    const statusFilter = document.querySelector("#statusFilter");
    const formTitle = document.querySelector("#addBookSection h2");
    const submitButton = form.querySelector('button[type="submit"]');
    const statusMessage = document.querySelector("#statusMessage");
    const pageError = document.querySelector("#pageError");
    const bookIdInput = document.querySelector("#bookId");
    const allowedStatuses = ["Want to Read", "Currently Reading", "Completed"];
    const memoryBooks = [];
    let books = [];

    const planoraStorage = window.PlanoraStorage;
    const candidateStorage = planoraStorage
        ? {
            getAllBooks: typeof planoraStorage.getAllBooks === "function"
                ? () => planoraStorage.getAllBooks()
                : typeof planoraStorage.loadBooks === "function"
                    ? () => planoraStorage.loadBooks()
                    : undefined,
            addBook: planoraStorage.addBook,
            updateBook: planoraStorage.updateBook,
            deleteBook: planoraStorage.deleteBook
        }
        : (
        ["loadBooks", "addBook", "updateBook", "deleteBook"]
            .every((method) => typeof window[method] === "function")
            ? {
                getAllBooks: () => window.loadBooks(),
                addBook: (book) => window.addBook(book),
                updateBook: (id, changes) => window.updateBook(id, changes),
                deleteBook: (id) => window.deleteBook(id)
            }
            : null
        );
    const storage = candidateStorage && ["getAllBooks", "addBook", "updateBook", "deleteBook"]
        .every((method) => typeof candidateStorage[method] === "function")
        ? candidateStorage : null;

    function loadBooks() {
        if (storage && typeof storage.getAllBooks === "function") {
            const storedBooks = storage.getAllBooks();
            return Array.isArray(storedBooks) ? storedBooks : [];
        }
        return memoryBooks;
    }

    function makeId() {
        return window.crypto && typeof window.crypto.randomUUID === "function"
            ? window.crypto.randomUUID()
            : `book-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    function saveNewBook(book) {
        if (storage && typeof storage.addBook === "function") {
            if (storage.addBook(book) === false) throw new Error("LocalStorage could not save the book.");
        } else {
            memoryBooks.push(book);
        }
    }

    function saveBookChanges(id, changes) {
        if (storage && typeof storage.updateBook === "function") {
            if (storage.updateBook(id, changes) === false) throw new Error("LocalStorage could not update the book.");
        } else {
            const index = memoryBooks.findIndex((book) => String(book.id) === String(id));
            if (index !== -1) memoryBooks[index] = { ...memoryBooks[index], ...changes };
        }
    }

    function removeBook(id) {
        if (storage && typeof storage.deleteBook === "function") {
            if (storage.deleteBook(id) === false) throw new Error("LocalStorage could not delete the book.");
        } else {
            const index = memoryBooks.findIndex((book) => String(book.id) === String(id));
            if (index !== -1) memoryBooks.splice(index, 1);
        }
    }

    function showMessage(message, isError = false) {
        statusMessage.textContent = message;
        statusMessage.classList.toggle("error", isError);
        statusMessage.hidden = !message;
    }

    function addText(parent, tagName, text, className) {
        const element = document.createElement(tagName);
        element.textContent = text;
        if (className) element.className = className;
        parent.append(element);
        return element;
    }

    function createActionButton(action, label, book) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.action = action;
        button.dataset.bookId = book.id;
        button.textContent = label;
        button.setAttribute("aria-label", `${label} ${book.title}`);
        return button;
    }

    function renderBooks() {
        books = loadBooks();
        const query = searchInput.value.trim().toLocaleLowerCase();
        const selectedStatus = statusFilter.value;
        const visibleBooks = books.filter((book) => {
            const matchesSearch = `${book.title || ""} ${book.author || ""}`
                .toLocaleLowerCase().includes(query);
            return matchesSearch && (selectedStatus === "All" || book.status === selectedStatus);
        });

        bookList.replaceChildren();
        if (visibleBooks.length === 0) {
            const hasBooks = books.length > 0;
            addText(bookList, "p", hasBooks
                ? "No books match your search or filter."
                : "Your bookshelf is empty. Add your first book above.", "empty-state");
            return;
        }

        visibleBooks.forEach((book) => {
            const card = document.createElement("article");
            card.className = "book-card";
            addText(card, "h3", book.title || "Untitled book");
            addText(card, "p", `Author: ${book.author || "Unknown"}`);
            if (book.genre) addText(card, "p", `Genre: ${book.genre}`);
            addText(card, "p", `Pages: ${book.currentPage} / ${book.totalPages}`);
            const progress = document.createElement("progress");
            progress.max = Math.max(1, Number(book.totalPages) || 1);
            progress.value = Math.min(Number(book.currentPage) || 0, progress.max);
            progress.setAttribute("aria-label", `Reading progress for ${book.title}`);
            card.append(progress);
            addText(card, "p", book.status || "Want to Read", "book-status");

            const actions = document.createElement("div");
            actions.className = "book-actions";
            actions.append(createActionButton("edit", "Edit", book));
            actions.append(createActionButton("delete", "Delete", book));
            card.append(actions);
            bookList.append(card);
        });
    }

    function resetForm() {
        form.reset();
        bookIdInput.value = "";
        document.querySelector("#currentPage").value = "0";
        formTitle.textContent = "Add a Book";
        submitButton.textContent = "Save Book";
        document.querySelector("#cancelEdit").hidden = true;
        pageError.textContent = "";
    }

    function beginEdit(book) {
        bookIdInput.value = book.id;
        document.querySelector("#bookTitle").value = book.title || "";
        document.querySelector("#bookAuthor").value = book.author || "";
        document.querySelector("#bookGenre").value = book.genre || "";
        document.querySelector("#totalPages").value = book.totalPages;
        document.querySelector("#currentPage").value = book.currentPage;
        document.querySelector("#bookStatus").value = allowedStatuses.includes(book.status)
            ? book.status : "Want to Read";
        formTitle.textContent = "Edit Book";
        submitButton.textContent = "Update Book";
        document.querySelector("#cancelEdit").hidden = false;
        showMessage("");
        document.querySelector("#addBookSection").scrollIntoView({ behavior: "smooth" });
        document.querySelector("#bookTitle").focus({ preventScroll: true });
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const totalPages = Number(document.querySelector("#totalPages").value);
        const currentPage = Number(document.querySelector("#currentPage").value);
        if (currentPage > totalPages) {
            pageError.textContent = "Current page cannot be greater than total pages.";
            document.querySelector("#currentPage").focus();
            return;
        }
        pageError.textContent = "";

        const data = {
            title: document.querySelector("#bookTitle").value.trim(),
            author: document.querySelector("#bookAuthor").value.trim(),
            genre: document.querySelector("#bookGenre").value.trim(),
            totalPages,
            currentPage,
            status: document.querySelector("#bookStatus").value
        };
        if (!data.title || !data.author) {
            showMessage("Please enter a book title and author.", true);
            return;
        }
        const editingId = bookIdInput.value;
        try {
            if (editingId) {
                saveBookChanges(editingId, data);
                showMessage("Book updated.");
            } else {
                saveNewBook({ id: makeId(), ...data });
                showMessage("Book added to your bookshelf.");
            }
            resetForm();
            renderBooks();
        } catch (error) {
            showMessage(`Could not save this book: ${error.message}`, true);
        }
    });

    bookList.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;
        const book = books.find((item) => String(item.id) === button.dataset.bookId);
        if (!book) return;

        if (button.dataset.action === "edit") {
            beginEdit(book);
        } else if (button.dataset.action === "delete") {
            if (!window.confirm(`Delete "${book.title}" from your bookshelf?`)) return;
            try {
                removeBook(book.id);
                if (String(bookIdInput.value) === String(book.id)) resetForm();
                showMessage("Book deleted.");
                renderBooks();
            } catch (error) {
                showMessage(`Could not delete this book: ${error.message}`, true);
            }
        }
    });

    searchInput.addEventListener("input", renderBooks);
    statusFilter.addEventListener("change", renderBooks);
    document.querySelector("#cancelEdit").addEventListener("click", () => {
        resetForm();
        showMessage("Edit cancelled.");
    });

    try {
        renderBooks();
    } catch (error) {
        showMessage(`Could not load your books: ${error.message}`, true);
    }
})();
