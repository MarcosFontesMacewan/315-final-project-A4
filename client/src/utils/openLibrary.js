// Looks up a book on Open Library by ISBN. Called from the browser with fetch (Lab 8 style)

const LANGUAGE_NAMES = {
  eng: 'English', fre: 'French', fra: 'French', spa: 'Spanish',
  ger: 'German', deu: 'German', ita: 'Italian', por: 'Portuguese',
  rus: 'Russian', jpn: 'Japanese', chi: 'Chinese', zho: 'Chinese',
};

  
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
    throw err; // BookForm catches this and shows "Lookup failed"; the form stays editable
  }
}

export function coverUrlForIsbn(isbn) {
  return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
}