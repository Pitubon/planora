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
    const coverInput = document.querySelector("#bookCover");
    const coverPreview = document.querySelector("#coverPreview");
    const coverError = document.querySelector("#coverError");
    const removeCoverButton = document.querySelector("#removeCover");
    const allowedStatuses = ["Want to Read", "Currently Reading", "Completed"];
    const allowedCoverTypes = {
        jpg: ["image/jpeg", "image/jpg", "image/pjpeg"],
        jpeg: ["image/jpeg", "image/jpg", "image/pjpeg"],
        png: ["image/png"],
        webp: ["image/webp"],
        gif: ["image/gif"],
        svg: ["image/svg+xml"]
    };
    const memoryBooks = [];
    let books = [];
    let selectedCoverFile = null;
    let selectedCoverUrl = "";
    let savedCoverStored = false;
    let coverWasRemoved = false;
    let coverLoading = false;
    let coverValidationId = 0;
    let coverPreviewUrl = "";
    let coverPreviewToken = 0;
    const assetObjectUrls = new Map();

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
            deleteBook: planoraStorage.deleteBook,
            saveBookAsset: planoraStorage.saveBookAsset,
            getBookAsset: planoraStorage.getBookAsset,
            deleteBookAsset: planoraStorage.deleteBookAsset,
            migrateLegacyCovers: planoraStorage.migrateLegacyCovers
        }
        : (
        ["loadBooks", "addBook", "updateBook", "deleteBook"]
            .every((method) => typeof window[method] === "function")
            ? {
                getAllBooks: () => window.loadBooks(),
                addBook: (book) => window.addBook(book),
                updateBook: (id, changes) => window.updateBook(id, changes),
                deleteBook: (id) => window.deleteBook(id),
                saveBookAsset: undefined,
                getBookAsset: undefined,
                deleteBookAsset: undefined,
                migrateLegacyCovers: undefined
            }
            : null
        );
    const storage = candidateStorage && ["getAllBooks", "addBook", "updateBook", "deleteBook"]
        .every((method) => typeof candidateStorage[method] === "function")
        ? candidateStorage : null;
    const assetStorage = candidateStorage && ["saveBookAsset", "getBookAsset", "deleteBookAsset", "migrateLegacyCovers"]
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

    function getCoverSource(cover) {
        if (typeof cover !== "string" || !cover) return "";
        if (/^data:image\/(jpeg|png|webp|gif|svg\+xml);base64,/i.test(cover)) return cover;
        try {
            const url = new URL(cover, window.location.href);
            return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
        } catch {
            return "";
        }
    }

    function createCoverPlaceholder() {
        const placeholder = document.createElement("div");
        placeholder.className = "book-cover book-cover-placeholder";
        placeholder.setAttribute("role", "img");
        placeholder.setAttribute("aria-label", "No cover uploaded");
        addText(placeholder, "span", "📖");
        addText(placeholder, "span", "PLANORA");
        return placeholder;
    }

    function createCoverImage(source, title) {
        const image = document.createElement("img");
        image.className = "book-cover";
        image.src = source;
        image.alt = title ? `Cover of ${title}` : "Selected book cover preview";
        image.loading = "lazy";
        image.addEventListener("error", () => image.replaceWith(createCoverPlaceholder()), { once: true });
        return image;
    }

    function createCoverElement(cover, title) {
        const source = getCoverSource(cover);
        return source ? createCoverImage(source, title) : createCoverPlaceholder();
    }

    async function getStoredCoverUrl(bookId) {
        if (!assetStorage) return "";
        const key = `${bookId}:cover`;
        if (assetObjectUrls.has(key)) return assetObjectUrls.get(key);
        const record = await assetStorage.getBookAsset(bookId, "cover");
        if (!record || !record.blob) return "";
        const url = URL.createObjectURL(record.blob);
        assetObjectUrls.set(key, url);
        return url;
    }

    function revokeStoredCoverUrl(bookId) {
        const key = `${bookId}:cover`;
        const url = assetObjectUrls.get(key);
        if (url) URL.revokeObjectURL(url);
        assetObjectUrls.delete(key);
    }

    function createBookCover(book) {
        if (!book.coverStored) return createCoverElement(book.cover, book.title || "Untitled book");
        const placeholder = createCoverPlaceholder();
        getStoredCoverUrl(book.id).then((url) => {
            if (url && placeholder.isConnected) {
                placeholder.replaceWith(createCoverImage(url, book.title || "Untitled book"));
            }
        }).catch(() => {});
        return placeholder;
    }

    function updateCoverPreview() {
        const title = document.querySelector("#bookTitle").value.trim();
        if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
        coverPreviewUrl = "";
        const previewToken = ++coverPreviewToken;
        let preview = createCoverPlaceholder();

        if (selectedCoverFile) {
            coverPreviewUrl = URL.createObjectURL(selectedCoverFile);
            preview = createCoverImage(coverPreviewUrl, title);
        } else if (selectedCoverUrl) {
            preview = createCoverElement(selectedCoverUrl, title);
        } else if (savedCoverStored && bookIdInput.value) {
            getStoredCoverUrl(bookIdInput.value).then((url) => {
                if (url && previewToken === coverPreviewToken) {
                    coverPreview.replaceChildren(createCoverImage(url, title));
                }
            }).catch(() => {});
        }

        coverPreview.replaceChildren(preview);
        removeCoverButton.hidden = !selectedCoverFile && !selectedCoverUrl && !savedCoverStored;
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
        updateDashboardStats();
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
            card.append(createBookCover(book));
            addText(card, "h3", book.title || "Untitled book");
            addText(card, "p", `Author: ${book.author || "Unknown"}`);
            if (book.genre) addText(card, "p", `Genre: ${book.genre}`);
            const totalPages = Number(book.totalPages) || 0;
            const currentPage = Number(book.currentPage) || 0;
            if (totalPages > 0) {
                addText(card, "p", `Pages: ${currentPage} / ${totalPages}`);
                const progress = document.createElement("progress");
                progress.max = totalPages;
                progress.value = Math.min(currentPage, totalPages);
                progress.setAttribute("aria-label", `Reading progress for ${book.title}`);
                card.append(progress);
            } else {
                addText(card, "p", `Pages read: ${currentPage} (total pages not provided)`);
            }
            addText(card, "p", book.status || "Want to Read", "book-status");

            const actions = document.createElement("div");
            actions.className = "book-actions";
            actions.append(createActionButton("edit", "Edit", book));
            actions.append(createActionButton("delete", "Delete", book));
            card.append(actions);
            bookList.append(card);
        });
    }

    function updateDashboardStats() {
        const totalBooks = books.length;
        const currentlyReading = books.filter((book) =>
            book.status === "Currently Reading" || book.status === "Reading"
        ).length;
        const completedBooks = books.filter((book) => book.status === "Completed").length;
        const totalPagesRead = books.reduce((total, book) => total + (Number(book.currentPage) || 0), 0);

        document.querySelector("#totalBooksStat").textContent = totalBooks;
        document.querySelector("#currentlyReadingStat").textContent = currentlyReading;
        document.querySelector("#completedBooksStat").textContent = completedBooks;
        document.querySelector("#totalPagesReadStat").textContent = totalPagesRead;
    }

    function resetForm() {
        coverValidationId += 1;
        coverLoading = false;
        selectedCoverFile = null;
        selectedCoverUrl = "";
        savedCoverStored = false;
        coverWasRemoved = false;
        form.reset();
        bookIdInput.value = "";
        document.querySelector("#currentPage").value = "0";
        formTitle.textContent = "Add a Book";
        submitButton.textContent = "Save Book";
        document.querySelector("#cancelEdit").hidden = true;
        pageError.textContent = "";
        coverError.textContent = "";
        updateCoverPreview();
    }

    function beginEdit(book) {
        bookIdInput.value = book.id;
        document.querySelector("#bookTitle").value = book.title || "";
        document.querySelector("#bookAuthor").value = book.author || "";
        document.querySelector("#bookGenre").value = book.genre || "";
        coverValidationId += 1;
        coverLoading = false;
        selectedCoverFile = null;
        selectedCoverUrl = book.cover || "";
        savedCoverStored = Boolean(book.coverStored);
        coverWasRemoved = false;
        coverInput.value = "";
        coverError.textContent = "";
        updateCoverPreview();
        document.querySelector("#totalPages").value = book.totalPages || "";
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

    async function saveFormBook(data, editingId) {
        const existingBook = editingId
            ? books.find((book) => String(book.id) === String(editingId))
            : null;
        const bookId = editingId || makeId();
        const isAdding = !editingId;
        const bookData = {
            ...data,
            id: bookId,
            cover: selectedCoverFile ? "" : selectedCoverUrl,
            coverStored: selectedCoverFile ? true : (savedCoverStored && !coverWasRemoved)
        };
        if (selectedCoverFile && !assetStorage) {
            throw new Error("Browser file storage is not available. Your cover was not saved.");
        }

        let previousCover = null;
        try {
            if (selectedCoverFile) {
                if (!isAdding) previousCover = await assetStorage.getBookAsset(bookId, "cover");
                await assetStorage.saveBookAsset(bookId, "cover", selectedCoverFile, selectedCoverFile.name || "book-cover");
            }
            if (isAdding) saveNewBook(bookData);
            else saveBookChanges(bookId, bookData);

            if (!isAdding && coverWasRemoved && existingBook?.coverStored) {
                try {
                    await assetStorage.deleteBookAsset(bookId, "cover");
                } catch (error) {
                    console.warn("The removed cover could not be cleaned up:", error);
                }
            }
            revokeStoredCoverUrl(bookId);
        } catch (error) {
            if (selectedCoverFile && assetStorage) {
                try {
                    if (previousCover) {
                        await assetStorage.saveBookAsset(bookId, "cover", previousCover.blob, previousCover.fileName);
                    } else {
                        await assetStorage.deleteBookAsset(bookId, "cover");
                    }
                } catch {
                    // Keep the original save error visible.
                }
            }
            throw error;
        }
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (coverLoading) {
            coverError.textContent = "Please wait for the cover preview to finish loading.";
            return;
        }
        const totalPagesInput = document.querySelector("#totalPages").value;
        const totalPages = totalPagesInput === "" ? 0 : Number(totalPagesInput);
        const currentPage = Number(document.querySelector("#currentPage").value);
        if (totalPages > 0 && currentPage > totalPages) {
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
            await saveFormBook(data, editingId);
            showMessage(editingId ? "Book updated." : "Book added to your bookshelf.");
            resetForm();
            renderBooks();
        } catch (error) {
            showMessage(`Could not save this book: ${error.message}`, true);
        }
    });

    bookList.addEventListener("click", async (event) => {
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
            } catch (error) {
                showMessage(`Could not delete this book: ${error.message}`, true);
                return;
            }
            let coverCleanupFailed = false;
            if (book.coverStored && assetStorage) {
                try {
                    await assetStorage.deleteBookAsset(book.id, "cover");
                } catch (error) {
                    coverCleanupFailed = true;
                    showMessage(`Book deleted, but its cover could not be removed: ${error.message}`, true);
                }
            }
            revokeStoredCoverUrl(book.id);
            if (String(bookIdInput.value) === String(book.id)) resetForm();
            if (!coverCleanupFailed) showMessage("Book deleted.");
            renderBooks();
        }
    });

    searchInput.addEventListener("input", renderBooks);
    statusFilter.addEventListener("change", renderBooks);
    document.querySelector("#cancelEdit").addEventListener("click", () => {
        resetForm();
        showMessage("Edit cancelled.");
    });

    coverInput.addEventListener("change", async () => {
        coverError.textContent = "";
        const file = coverInput.files[0];
        if (!file) return;
        const validationId = ++coverValidationId;
        coverLoading = false;
        const extension = file.name.split(".").pop().toLocaleLowerCase();
        const expectedTypes = allowedCoverTypes[extension];
        const actualType = file.type.toLocaleLowerCase();
        if (!expectedTypes || (actualType && !expectedTypes.includes(actualType))) {
            coverInput.value = "";
            coverError.textContent = "That file type is not supported. Choose a JPG, PNG, WEBP, GIF, or SVG image.";
            return;
        }

        coverLoading = true;
        const previewUrl = URL.createObjectURL(file);
        const isImage = await new Promise((resolve) => {
            const image = new Image();
            image.addEventListener("load", () => resolve(true), { once: true });
            image.addEventListener("error", () => resolve(false), { once: true });
            image.src = previewUrl;
        });
        URL.revokeObjectURL(previewUrl);
        if (validationId !== coverValidationId) return;
        coverLoading = false;
        if (!isImage) {
            coverInput.value = "";
            coverError.textContent = "That file is not a readable image. Please choose another file.";
            return;
        }
        selectedCoverFile = file;
        selectedCoverUrl = "";
        savedCoverStored = false;
        coverWasRemoved = false;
        updateCoverPreview();
    });

    removeCoverButton.addEventListener("click", () => {
        coverValidationId += 1;
        coverLoading = false;
        selectedCoverFile = null;
        selectedCoverUrl = "";
        savedCoverStored = false;
        coverWasRemoved = true;
        coverInput.value = "";
        coverError.textContent = "";
        updateCoverPreview();
    });

    try {
        updateCoverPreview();
        renderBooks();
        if (assetStorage) assetStorage.migrateLegacyCovers().then(renderBooks).catch(console.warn);
    } catch (error) {
        showMessage(`Could not load your books: ${error.message}`, true);
    }
})();
