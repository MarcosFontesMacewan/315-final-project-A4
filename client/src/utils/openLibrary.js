// Fake ISBN lookup for the prototype

const FAKE_RESULTS = {
    '9780553418026': { title: 'The Martian', author: 'Andy Weir', genre: 'Science Fiction', language: 'English' },
    '9780593135204': { title: 'Project Hail Mary', author: 'Andy Weir', genre: 'Science Fiction', language: 'English' },
    '9780441569595': { title: 'Neuromancer', author: 'William Gibson', genre: 'Science Fiction', language: 'English' },
  };

  const LANGUAGE_NAMES = {
  eng: 'English', fre: 'French', fra: 'French', spa: 'Spanish',
  ger: 'German', deu: 'German', ita: 'Italian', por: 'Portuguese',
  rus: 'Russian', jpn: 'Japanese', chi: 'Chinese', zho: 'Chinese',
};
  
  // Pretend to wait for the network
  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  
  // Returns the book details, or null when the ISBN is not found
  export async function lookUpIsbn(isbn) {
  const url = `https://openlibrary.org/search.json?isbn=${isbn}&fields=title,author_name,subject,language&limit=1`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Open Library ${res.status}`);

    const data = await res.json();
    const doc = data.docs?.[0];
    if (!doc) return null; // not found, form shows "Book not found"

    return {
      title: doc.title || '',
      author: doc.author_name?.[0] || 'Unknown Author',
      genre: doc.subject?.[0] || 'General',
      language: LANGUAGE_NAMES[doc.language?.[0]] || 'Unknown',
    };
  } catch (err) {
    console.error('Open Library lookup failed:', err);
    return null; // network failure, "Book not found" path, form stays editable
  }
}

export function coverUrlForIsbn(isbn) {
  return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
}