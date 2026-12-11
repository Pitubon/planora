# Planora

Planora is a simple digital bookshelf made with HTML, CSS, and vanilla JavaScript. Use it to keep track of the books you want to read, are reading, or have finished.

## Features

- Add, edit, and delete books
- Record each book's title, author, genre, optional total page count, reading progress, and status
- Search books by title or author
- Filter the bookshelf by reading status
- Upload, preview, replace, or remove a book cover
- Keep book details and covers after refreshing the page

## Run Planora

Planora is a static website. Open the project folder in Visual Studio Code and start a local web server with the **Live Server** extension. In the file explorer, right-click `index.html` and choose **Open with Live Server**. The app will open in your browser.

You can also use any other local web server. Open the local address it provides, such as `http://127.0.0.1:5500`, in your browser.

## Using the bookshelf

1. Fill in the book details. The total page count and cover image are optional.
2. Choose **Save Book** to add the book to your shelf.
3. Use the search field or status filter to find books.
4. Choose a book's edit or delete control to manage it.

Cover uploads support JPG, JPEG, PNG, WEBP, GIF, and SVG images. If you do not choose a cover, Planora displays a placeholder.

## Where your data is saved

Planora stores book details in your browser's LocalStorage and uploaded cover images in IndexedDB. This keeps them available in the same browser on the same computer after a refresh. The data is not automatically shared with other people or computers, and clearing the browser's site data may remove it.

## Project files

```text
planora/
|-- index.html       # Page structure and book form
|-- css/
|   `-- style.css    # Layout and visual styles
|-- js/
|   |-- storage.js   # Saving and loading books and cover images
|   `-- app.js       # Book form, search, filters, and bookshelf behavior
`-- README.md        # Project guide
```

The app loads `storage.js` before `app.js`, so the bookshelf functions are available to the interface code.
