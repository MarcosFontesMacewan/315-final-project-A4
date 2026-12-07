import { useState } from 'react';
import { useAuth } from '../../context/AuthContext'; 
import { useData } from '../../context/DataContext';
import BookCard from '../../components/ui/BookCard';
import SearchBar from '../../components/ui/SearchBar';
import FilterSelect from '../../components/ui/FilterSelect';

export default function Catalog() {
  const { user } = useAuth();
  const { books, availableCopies, borrowBook, requests } = useData();
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState(null);
  const [language, setLanguage] = useState(null);

  const genres = [...new Set(books.map((b) => b.genre))];
  const languages = [...new Set(books.map((b) => b.language))];

  const filtered = books.filter((b) => {
    const q = query.toLowerCase();
    const matchesQuery =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.isbn.includes(q);
    return matchesQuery && (!genre || b.genre === genre) && (!language || b.language === language);
  });

  const hasPendingRequest = (bookId) => {
    if (!user) return false;
    return requests.some(
      (r) => r.memberId === user.id && r.bookId === bookId && r.status === 'Pending'
    );
  };

  const renderFooter = (book) => {
    if (hasPendingRequest(book.id)) {
      return <button disabled>Requested</button>;
    }
    
    if (availableCopies(book.id).length === 0) {
      return <span>Unavailable</span>;
    }

    return (
      <button
        onClick={async () => {
          const res = await borrowBook(book.id);
          if (!res.ok) alert(res.reason); 
        }}
      >
        Borrow
      </button>
    );
  };

  return (
    <div className="catalog-page">
      <h1>Catalog</h1>
      <div className="catalog-toolbar">
        <SearchBar value={query} onChange={setQuery} />
        <FilterSelect label="Genre" options={genres} selected={genre} onSelect={setGenre} />
        <FilterSelect label="Language" options={languages} selected={language} onSelect={setLanguage} />
      </div>
      <div className="book-grid">
        {filtered.map((b) => (
          <BookCard
            key={b.id}
            book={b}
            footer={renderFooter(b)}
          />
        ))}
        {filtered.length === 0 && <p>No books match your filters.</p>}
      </div>
    </div>
  );
}