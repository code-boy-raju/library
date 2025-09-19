
    /* ======= Data storage keys and helpers ======= */
    const STORAGE_KEYS = { books: 'mybooks_v1', history: 'mybooks_history_v1' };

    // util: generate id
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

    // read/write localStorage
    const readStorage = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k) || 'null') || [];
      } catch (e) { return []; }
    };
    const writeStorage = (k, data) => localStorage.setItem(k, JSON.stringify(data));

    // format datetime
    const fmt = (iso) => {
      const d = new Date(iso);
      return d.toLocaleString();
    };

    /* ======= App state ======= */
    let books = readStorage(STORAGE_KEYS.books); // array of book objects
    let history = readStorage(STORAGE_KEYS.history); // array of history entries

    /* book object shape:
      {
        id, title, author, categories: [..], notes, addedAt, borrowed: false, borrower: null, borrowedAt: null
      }
    */

    /* ======= DOM references ======= */
    const $ = sel => document.querySelector(sel);
    const cardsEl = $('#cards');
    const noBooksEl = $('#noBooks');
    const titleInput = $('#titleInput');
    const authorInput = $('#authorInput');
    const categoriesInput = $('#categoriesInput');
    const notesInput = $('#notesInput');
    const saveBtn = $('#saveBtn');
    const clearBtn = $('#clearBtn');
    const addBookBtn = $('#addBookBtn');
    const searchInput = $('#search');
    const categoryFilter = $('#categoryFilter');
    const sortBy = $('#sortBy');
    const borrowSelect = $('#borrowSelect');
    const borrowerInput = $('#borrowerInput');
    const borrowBtn = $('#borrowBtn');
    const returnBtn = $('#returnBtn');
    const historyList = $('#historyList');
    const exportBtn = $('#exportBtn');
    const importBtn = $('#importBtn');
    const clearHistoryBtn = $('#clearHistoryBtn');
    const statTotal = $('#statTotal');
    const statBorrowed = $('#statBorrowed');
    const statCats = $('#statCats');
    const noBooksMsg = $('#noBooks');

    // edit mode
    let editId = null;

    /* ======= Rendering ======= */
    function render() {
      // reorder/sort
      let list = [...books];
      const sortVal = sortBy.value;
      if (sortVal === 'title_asc') list.sort((a,b)=>a.title.localeCompare(b.title));
      else if (sortVal === 'title_desc') list.sort((a,b)=>b.title.localeCompare(a.title));
      else if (sortVal === 'author_asc') list.sort((a,b)=>a.author.localeCompare(b.author));
      else list.sort((a,b)=>b.addedAt < b.addedAt ? 1 : -1); // newest first

      // filter by search & category
      const q = (searchInput.value || '').trim().toLowerCase();
      const cat = categoryFilter.value;
      if (q) {
        list = list.filter(b => b.title.toLowerCase().includes(q) || (b.author || '').toLowerCase().includes(q));
      }
      if (cat) {
        list = list.filter(b => (b.categories||[]).includes(cat));
      }

      // show/hide no books
      if (list.length === 0) {
        noBooksMsg.style.display = 'block';
      } else {
        noBooksMsg.style.display = 'none';
      }

      // build cards
      cardsEl.innerHTML = '';
      for (const book of list) {
        const div = document.createElement('div');
        div.className = 'card';

        const cover = document.createElement('div');
        cover.className = 'cover';
        // show initials
        const initials = (book.title || 'B').split(' ').map(s => s[0]).join('').slice(0,2).toUpperCase();
        cover.textContent = initials;

        const meta = document.createElement('div');
        meta.className = 'meta';
        const h3 = document.createElement('h3');
        h3.textContent = book.title || 'Untitled';
        const p = document.createElement('p');
        p.innerHTML = `<strong class="muted">${book.author || 'Unknown'}</strong> • Added ${fmt(book.addedAt)}`;

        // tags
        const tags = document.createElement('div');
        tags.className = 'tags';
        (book.categories||[]).forEach(t => {
          const tEl = document.createElement('div');
          tEl.className = 'tag';
          tEl.textContent = t;
          tags.appendChild(tEl);
        });

        // actions
        const actions = document.createElement('div');
        actions.className = 'actions';
        const edit = document.createElement('button');
        edit.className = 'pill';
        edit.textContent = 'Edit';
        edit.onclick = () => loadForEdit(book.id);

        const remove = document.createElement('button');
        remove.className = 'pill';
        remove.textContent = 'Delete';
        remove.onclick = () => {
          if (confirm(`Delete "${book.title}"?`)) removeBook(book.id);
        };

        const borrowBtn = document.createElement('button');
        borrowBtn.className = 'pill';
        borrowBtn.textContent = book.borrowed ? `Borrowed by ${book.borrower}` : 'Borrow';
        if (book.borrowed) borrowBtn.classList.add('borrowed');

        borrowBtn.onclick = () => {
          if (book.borrowed) {
            // quick return
            if (confirm(`Mark as returned?`)) returnBook(book.id);
          } else {
            const name = prompt('Borrower name (quick):');
            if (name) borrowBook(book.id, name);
          }
        };

        const historyBtn = document.createElement('button');
        historyBtn.className = 'pill';
        historyBtn.textContent = 'History';
        historyBtn.onclick = () => showBookHistory(book.id);

        actions.appendChild(edit);
        actions.appendChild(remove);
        actions.appendChild(borrowBtn);
        actions.appendChild(historyBtn);

        meta.appendChild(h3);
        meta.appendChild(p);
        meta.appendChild(tags);
        meta.appendChild(actions);

        div.appendChild(cover);
        div.appendChild(meta);
        cardsEl.appendChild(div);
      }

      renderCategoryOptions();
      renderBorrowSelect();
      renderHistory();
      renderStats();
    }

    function renderCategoryOptions() {
      // collect unique categories
      const cats = new Set();
      books.forEach(b => (b.categories||[]).forEach(c => cats.add(c)));
      const current = categoryFilter.value;
      categoryFilter.innerHTML = '<option value="">All categories</option>';
      for (const c of [...cats].sort()) {
        const o = document.createElement('option');
        o.value = c; o.textContent = c;
        categoryFilter.appendChild(o);
      }
      if ([...categoryFilter.options].some(o=>o.value===current)) categoryFilter.value = current;
    }

    function renderBorrowSelect(){
      borrowSelect.innerHTML = '<option value="">-- choose a book --</option>';
      for (const b of books) {
        const o = document.createElement('option');
        o.value = b.id;
        o.textContent = `${b.title} — ${b.borrowed ? '(Borrowed)' : 'Available'}`;
        borrowSelect.appendChild(o);
      }
    }

    function renderHistory(){
      historyList.innerHTML = '';
      const last = [...history].slice().reverse().slice(0,50); // most recent first
      if (last.length===0) {
        historyList.innerHTML = '<div class="muted-very center" style="padding:10px">No activity yet</div>';
        return;
      }
      for (const h of last) {
        const div = document.createElement('div');
        div.className = 'history-item';
        const left = document.createElement('div');
        left.innerHTML = `<strong>${h.type === 'borrow' ? 'Borrowed' : 'Returned'}</strong> ${h.bookTitle}`;
        const right = document.createElement('div');
        right.innerHTML = `<div class="muted">${h.person || '—'} • ${fmt(h.at)}</div>`;
        div.appendChild(left); div.appendChild(right);
        historyList.appendChild(div);
      }
    }

    function renderStats(){
      statTotal.textContent = books.length;
      statBorrowed.textContent = books.filter(b=>b.borrowed).length;
      const cats = new Set(); books.forEach(b => (b.categories||[]).forEach(c=>cats.add(c)));
      statCats.textContent = cats.size;
    }

    /* ======= CRUD operations ======= */

    function saveBookFromForm(){
      const title = titleInput.value.trim();
      if (!title) return alert('Please provide a title.');
      const author = authorInput.value.trim();
      const cats = categoriesInput.value.split(',').map(s=>s.trim()).filter(Boolean);
      const notes = notesInput.value.trim();
      if (editId) {
        // update existing
        const b = books.find(x=>x.id===editId);
        if (!b) return alert('Book not found.');
        b.title = title; b.author = author; b.categories = cats; b.notes = notes;
        writeStorage(STORAGE_KEYS.books, books);
        editId = null;
        saveBtn.textContent = 'Save Book';
      } else {
        const newBook = {
          id: uid(),
          title,
          author,
          categories: cats,
          notes,
          addedAt: new Date().toISOString(),
          borrowed: false, borrower: null, borrowedAt: null
        };
        books.push(newBook);
        writeStorage(STORAGE_KEYS.books, books);
      }
      clearForm();
      render();
    }

    function loadForEdit(id){
      const b = books.find(x=>x.id===id);
      if (!b) return alert('Not found');
      editId = id;
      titleInput.value = b.title;
      authorInput.value = b.author || '';
      categoriesInput.value = (b.categories || []).join(', ');
      notesInput.value = b.notes || '';
      saveBtn.textContent = 'Update Book';
      window.scrollTo({top:0,behavior:'smooth'});
    }

    function clearForm(){
      editId = null;
      titleInput.value = '';
      authorInput.value = '';
      categoriesInput.value = '';
      notesInput.value = '';
      saveBtn.textContent = 'Save Book';
    }

    function removeBook(id){
      books = books.filter(b=>b.id!==id);
      // also remove related history entries? keep them for audit — optional: we keep
      writeStorage(STORAGE_KEYS.books, books);
      render();
    }

    function borrowBook(id, person){
      const b = books.find(x=>x.id===id);
      if (!b) return alert('Book not found');
      if (b.borrowed) return alert('Already borrowed');
      b.borrowed = true;
      b.borrower = person;
      b.borrowedAt = new Date().toISOString();
      history.push({ id: uid(), type: 'borrow', bookId: b.id, bookTitle: b.title, person, at: new Date().toISOString() });
      writeStorage(STORAGE_KEYS.books, books);
      writeStorage(STORAGE_KEYS.history, history);
      render();
    }

    function returnBook(id){
      const b = books.find(x=>x.id===id);
      if (!b) return alert('Book not found');
      if (!b.borrowed) return alert('This book is not marked borrowed');
      const person = b.borrower;
      b.borrowed = false;
      b.borrower = null;
      b.borrowedAt = null;
      history.push({ id: uid(), type: 'return', bookId: b.id, bookTitle: b.title, person, at: new Date().toISOString() });
      writeStorage(STORAGE_KEYS.books, books);
      writeStorage(STORAGE_KEYS.history, history);
      render();
    }

    function showBookHistory(bookId){
      // show recent history for the book
      const entries = history.filter(h => h.bookId === bookId).slice(-20).reverse();
      if (entries.length === 0) {
        alert('No history for this book yet.');
        return;
      }
      const lines = entries.map(e => `${e.type.toUpperCase()}: ${e.person || '—'} • ${fmt(e.at)}`);
      alert(`History for ${entries[0].bookTitle}\n\n` + lines.join('\n'));
    }

    /* ======= Borrow form button handlers ======= */
    borrowBtn.addEventListener('click', () => {
      const bid = borrowSelect.value;
      const person = (borrowerInput.value || '').trim();
      if (!bid) return alert('Choose a book to borrow');
      if (books.find(b=>b.id===bid).borrowed) return alert('Already borrowed');
      if (!person) return alert('Enter borrower name');
      borrowBook(bid, person);
      borrowerInput.value = '';
      borrowSelect.value = '';
    });

    returnBtn.addEventListener('click', () => {
      const bid = borrowSelect.value;
      if (!bid) return alert('Choose a book to return');
      const b = books.find(x=>x.id===bid);
      if (!b.borrowed) return alert('This book is not borrowed');
      if (!confirm(`Mark "${b.title}" as returned?`)) return;
      returnBook(bid);
      borrowSelect.value = '';
    });

    /* ======= Search debounce to reduce re-renders ======= */
    let debounceTimer = null;
    searchInput.addEventListener('input', () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(()=> {
        render();
      }, 250);
    });

    // other controls:
    categoryFilter.addEventListener('change', render);
    sortBy.addEventListener('change', render);

    // save form
    saveBtn.addEventListener('click', saveBookFromForm);
    clearBtn.addEventListener('click', clearForm);
    addBookBtn.addEventListener('click', () => {
      clearForm();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      titleInput.focus();
    });

    // export/import backups
    exportBtn.addEventListener('click', () => {
      const payload = { books, history, exportedAt: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `mybooks_backup_${(new Date()).toISOString().slice(0,10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    });

    importBtn.addEventListener('click', async () => {
      // create a hidden file input to import
      const input = document.createElement('input'); input.type = 'file'; input.accept = 'application/json';
      input.onchange = () => {
        const f = input.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          try {
            const json = JSON.parse(ev.target.result);
            if (!json.books || !Array.isArray(json.books)) return alert('Invalid backup file');
            // merge by id (overwrite existing books with same id)
            const map = new Map(books.map(b=>[b.id,b]));
            json.books.forEach(b => map.set(b.id, b));
            books = [...map.values()];
            // append/merge history (simple concat)
            if (Array.isArray(json.history)) {
              history = [...history, ...json.history];
            }
            writeStorage(STORAGE_KEYS.books, books);
            writeStorage(STORAGE_KEYS.history, history);
            render();
            alert('Import complete.');
          } catch (e) {
            alert('Failed to import: ' + e.message);
          }
        };
        reader.readAsText(f);
      };
      input.click();
    });

    // clear history
    clearHistoryBtn.addEventListener('click', () => {
      if (!confirm('Clear all history records? This cannot be undone.')) return;
      history = [];
      writeStorage(STORAGE_KEYS.history, history);
      render();
    });

    // helper: initial render
    render();

    // small accessibility: keyboard shortcut "N" to focus new book title
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'n' && (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA')) {
        titleInput.focus();
        e.preventDefault();
      }
    });

    // expose some useful functions for dev console
    window.__LIB = { books, history, save: ()=>{ writeStorage(STORAGE_KEYS.books, books); writeStorage(STORAGE_KEYS.history, history); } };
