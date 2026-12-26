/* Interacciones de la capa premium: estante, selector de lectura y sedes. */
(() => {
  class GramataShelf extends HTMLElement {
    connectedCallback() {
      this.slots = [...this.querySelectorAll('.gh__slot')];
      this.info = this.querySelector('.gh__info');
      if (!this.info) return;

      this.slots.forEach((slot) => {
        const book = slot.querySelector('.gh__book');
        slot.addEventListener('pointerenter', (event) => {
          if (event.pointerType === 'mouse') this.open(slot);
        });
        book.addEventListener('focus', () => {
          if (book.matches(':focus-visible')) this.open(slot);
        });
        // En pantallas táctiles el primer toque abre el libro y el segundo lo visita.
        book.addEventListener('click', (event) => {
          if (slot.classList.contains('is-open')) return;
          event.preventDefault();
          this.open(slot);
        });
      });
    }

    open(slot) {
      if (slot.classList.contains('is-open')) return;
      this.slots.forEach((item) => item.classList.toggle('is-open', item === slot));

      const book = slot.querySelector('.gh__book');
      this.querySelector('[data-gh-title]').textContent = book.dataset.title;
      this.querySelector('[data-gh-author]').textContent = book.dataset.author;
      this.querySelector('[data-gh-price]').textContent = book.dataset.price;
      this.querySelector('[data-gh-link]').href = book.href;

      this.info.classList.remove('is-changing');
      void this.info.offsetWidth;
      this.info.classList.add('is-changing');
    }
  }

  class GramataTabs extends HTMLElement {
    connectedCallback() {
      this.tabs = [...this.querySelectorAll('[role="tab"]')];
      this.tabs.forEach((tab) => tab.addEventListener('click', () => this.select(tab)));
      this.addEventListener('keydown', (event) => {
        const index = this.tabs.indexOf(event.target);
        if (index < 0) return;
        const last = this.tabs.length - 1;
        const next = {
          ArrowDown: index === last ? 0 : index + 1,
          ArrowRight: index === last ? 0 : index + 1,
          ArrowUp: index === 0 ? last : index - 1,
          ArrowLeft: index === 0 ? last : index - 1,
          Home: 0,
          End: last,
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        this.select(this.tabs[next]);
        this.tabs[next].focus();
      });
      this.addEventListener('shopify:block:select', (event) => {
        if (this.tabs.includes(event.target)) this.select(event.target);
      });
    }

    select(selected) {
      this.tabs.forEach((tab) => {
        const active = tab === selected;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
      });
    }
  }

  class GramataSedes extends HTMLElement {
    connectedCallback() {
      this.sedes = [...this.querySelectorAll('.gs__sede')];
      this.map = this.querySelector('.gs__map iframe');
      this.current = this.sedes.find((sede) => sede.open);
      this.sedes.forEach((sede) =>
        sede.addEventListener('toggle', () => {
          if (!sede.open || sede === this.current) return;
          this.current = sede;
          this.sedes.forEach((other) => {
            if (other !== sede) other.open = false;
          });
          if (this.map) this.map.src = `https://www.google.com/maps?q=${sede.dataset.map}&z=16&hl=es&output=embed`;
        })
      );
    }
  }

  // "Ver más libros": agrega la página siguiente sin recargar.
  class GramataMore extends HTMLElement {
    connectedCallback() {
      this.addEventListener('click', (event) => {
        const button = event.target.closest('.gc-more__button');
        if (!button || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        this.load(button);
      });
    }

    async load(button) {
      if (this.busy) return;
      this.busy = true;
      button.classList.add('is-loading');
      button.textContent = 'Buscando en los estantes…';
      const url = new URL(button.href);
      const page = Number(url.searchParams.get('page')) || 2;

      try {
        const request = new URL(url);
        request.searchParams.set('section_id', this.dataset.section);
        const response = await fetch(request);
        if (!response.ok) throw new Error(response.status);
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        const items = [...html.querySelectorAll('#product-grid > li')];
        const next = html.querySelector('gramata-more');
        if (!items.length || !next) throw new Error('empty');

        // Los libros sin portada van al final de su propia tanda, no de toda la lista.
        items.forEach((item, index) => {
          item.classList.remove('scroll-trigger', 'animate--slide-in');
          item.classList.add('gc-arrive');
          item.style.setProperty('--i', index % 10);
          item.style.order = page * 2 + (item.querySelector('.card--text') ? 1 : 0);
        });
        document.getElementById('product-grid').append(...items);
        this.innerHTML = next.innerHTML;
        items[0].querySelector('.card > .card__content .card__heading a')?.focus({ preventScroll: true });
      } catch {
        window.location.href = url.href;
      }
      this.busy = false;
    }
  }

  // La categoría actual queda a la vista en la barra deslizable.
  class GramataShelfNav extends HTMLElement {
    connectedCallback() {
      const list = this.querySelector('ul');
      const current = this.querySelector('[aria-current]');
      if (current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
    }
  }

  const define = (name, element) => customElements.get(name) || customElements.define(name, element);
  define('gramata-shelf', GramataShelf);
  define('gramata-tabs', GramataTabs);
  define('gramata-sedes', GramataSedes);
  define('gramata-more', GramataMore);
  define('gramata-shelf-nav', GramataShelfNav);

  // La portada elegida viaja hasta la ficha del producto (navegadores con View Transitions).
  let travelling;
  document.addEventListener('click', (event) => {
    const card = event.target.closest?.('.product-card-wrapper, .gl__book, .gh__book');
    travelling = event.target.closest?.('a') && card ? card.querySelector('img') : null;
  });
  window.addEventListener('pageswap', (event) => {
    if (!event.viewTransition || !travelling) return;
    document.querySelectorAll('.product__media-item img').forEach((image) => (image.style.viewTransitionName = 'none'));
    travelling.style.viewTransitionName = 'gramata-cover';
    event.viewTransition.finished.finally(() => (travelling.style.viewTransitionName = ''));
  });
})();
