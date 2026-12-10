// Calculate all dashboard statistics directly from the shared books array
function getDashboardStats(booksArray = books) {
  const totalBooks = booksArray.length;

  const currentlyReading = booksArray.filter(
    (book) => book.status === "Currently Reading"
  ).length;

  const completed = booksArray.filter(
    (book) => book.status === "Completed"
  ).length;

  const totalPagesRead = booksArray.reduce(
    (sum, book) => sum + (Number(book.currentPage) || 0),
    0
  );

  return {
    totalBooks,
    currentlyReading,
    completed,
    totalPagesRead
  };
}