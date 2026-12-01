        { title: "Метарепозиторий даёт одну точку входа", thesis: "Хранилище OpenSpec хранит требования и изменения, а сервисный репозиторий сохраняет код и тесты.", copy: "Аналитик получает готовый продуктовый контур, запускает навык подготовки и ведёт изменение с моделью в VS Code. Фактические активные изменения принятой базы переносятся с зависимостями в хранилище. Затем аналитик проходит маршрут шага 5 по лимиту суммы. Код не меняется на этом этапе. Навык подготовки подключает копию сервиса; применение изменения выполняет разработчик после его принятия.", boundary: "Метарепозиторий не даёт права изменять все сервисы как единый пакет; разработчик работает в отдельной папке сервиса, а не в read-only .workspace. Ссылки на гайд и OpenSpec — рабочие точки входа, а не финальный бизнес-результат.", transition: "Последний слайд показывает, как проверяется расширение на один продукт и портфель." },
        { title: "От учебного примера — к портфелю продуктов", thesis: "Стандарт расширяется только после наблюдаемого результата на предыдущем масштабе.", copy: "Сначала ученик проходит подготовку, затем шаги 1–3, «Как работает команда продукта» (шаг 4), шаг 5 с моделью и ветви шага 6; практикум идёт после них. Ручное изменение OpenSpec со сроком в годах в шаге 3 — обязательная часть маршрута; для шага 5 нужна проверенная выданная база или ваш принятый результат шага 3. Одобрение и комментарии шага 5 оставляют разные люди. Блоки «С моделью» используют те же файлы. Реализация вынесена в отдельный практикум. Затем один реальный продукт получает хранилище OpenSpec и измеримый пробный запуск. При стабильности критерии переносятся в портфель через управляемые запросы на слияние.", boundary: "Учебный пример подтверждает маршрут ТЗ; он не доказывает бизнес-эффект или готовность всего контура.", transition: "Ближайший шаг — повторяемый пробный запуск с сохранённой базой требований и независимыми проверками." },
      ];
      const initialSlideMatch = window.location.hash.match(/slide-(\d+)/);
      const initialSlide = Number.parseInt(initialSlideMatch?.[1] || "1", 10);
      let index = Number.isFinite(initialSlide) ? Math.max(0, Math.min(total - 1, initialSlide - 1)) : 0;
      const hasInitialSlideHash = Boolean(initialSlideMatch);
      // This page is a slide deck, so it always uses the focused canvas. The
      // former presentation/document switch was removed from the UI; keeping
      // one deterministic mode avoids a second navigation model and layout
      // jumps between the catalog and the deck.
      const presentation = true;

      const pad = value => String(value).padStart(2, "0");

      const updateUrl = () => {
        const url = new URL(window.location.href);
        url.hash = `slide-${index + 1}`;
        window.history.replaceState(null, "", url);
      };

      const render = ({ syncUrl = true } = {}) => {
        document.body.classList.toggle("is-presentation", presentation);
        slides.forEach((slide, slideIndex) => {
          const active = slideIndex === index;
          slide.classList.toggle("is-active", active);
          slide.setAttribute("aria-hidden", "false");
          if (active) slide.setAttribute("tabindex", "-1");
          else slide.removeAttribute("tabindex");
        });
        counter.textContent = `${pad(index + 1)} / ${pad(total)}`;
        progress.style.width = `${((index + 1) / total) * 100}%`;
        previous.disabled = index === 0;
        next.disabled = index === total - 1;
        overviewItems.forEach(item => { item.classList.toggle("is-current", Number(item.dataset.jump) === index + 1); });
        const note = speakerNotes[index];
        speakerTitle.textContent = `Доклад: ${note.title}`;
        speakerContext.textContent = `Слайд ${index + 1} · 35–60 секунд`;
        speakerThesis.textContent = note.thesis;
        speakerCopy.textContent = note.copy;
        speakerBoundary.textContent = note.boundary;
        speakerTransition.textContent = note.transition;
        if (syncUrl) updateUrl();
      };

      let navigationTarget = null;

      const go = target => {
        const nextIndex = Math.max(0, Math.min(total - 1, target));
        const alreadyAtTarget = nextIndex === index;
        index = nextIndex;
        const targetSlide = document.getElementById(`slide-${index + 1}`);
        navigationTarget = alreadyAtTarget ? null : index;
        render();
        targetSlide.scrollIntoView({ behavior: "auto", block: "start" });
        targetSlide.focus({ preventScroll: true });
      };

      let overviewOpener = overviewToggle;
      let speakerOpener = speakerToggle;
      let modalScrollLock = null;

      const syncModalScrollLock = () => {
        const modalOpen = overview.classList.contains("is-open") || speakerPanel.classList.contains("is-open");
        if (modalOpen && modalScrollLock === null) {
          modalScrollLock = {
            scrollY: window.scrollY,
            htmlOverflow: document.documentElement.style.overflow,
            bodyOverflow: document.body.style.overflow,
          };
          document.documentElement.style.overflow = "hidden";
          document.body.style.overflow = "hidden";
        } else if (!modalOpen && modalScrollLock !== null) {
          const previous = modalScrollLock;
          modalScrollLock = null;
          document.documentElement.style.overflow = previous.htmlOverflow;
          document.body.style.overflow = previous.bodyOverflow;
          window.scrollTo(0, previous.scrollY);
        }
      };

      const trapFocus = (event, container) => {
        const focusable = [...container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])")].filter(element => !element.disabled && !element.hidden);
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      };

      const setSpeaker = (open, restoreFocus = true) => {
        if (open && overview.classList.contains("is-open")) setOverview(false, false);
        if (open) {
          const activeElement = document.activeElement;
          speakerOpener = activeElement instanceof HTMLElement && !speakerPanel.contains(activeElement) ? activeElement : speakerToggle;
        }
        speakerPanel.classList.toggle("is-open", open);
        speakerScrim.classList.toggle("is-open", open);
        speakerPanel.setAttribute("aria-hidden", String(!open));
        speakerToggle.setAttribute("aria-expanded", String(open));
        pageRegions.forEach(region => { region.inert = open; });
        syncModalScrollLock();
        if (open) speakerClose.focus();
        else if (restoreFocus) (speakerOpener?.isConnected ? speakerOpener : speakerToggle).focus();
      };

      const setOverview = (open, restoreFocus = true) => {
        if (open && speakerPanel.classList.contains("is-open")) setSpeaker(false, false);
        if (open) {
          const activeElement = document.activeElement;
          overviewOpener = activeElement instanceof HTMLElement && !overview.contains(activeElement)
            ? activeElement
            : overviewToggle;
        }
        overview.classList.toggle("is-open", open);
        overviewScrim.classList.toggle("is-open", open);
        overview.setAttribute("aria-hidden", String(!open));
        overviewToggle.setAttribute("aria-expanded", String(open));
        pageRegions.forEach(region => { region.inert = open; });
        syncModalScrollLock();
        if (open) overviewClose.focus();
        if (!open && restoreFocus) {
          const returnFocus = overviewOpener?.isConnected ? overviewOpener : overviewToggle;
          returnFocus.focus();
          overviewOpener = overviewToggle;
        }
      };

      previous.addEventListener("click", () => go(index - 1));
      next.addEventListener("click", () => go(index + 1));
      overviewToggle.addEventListener("click", () => setOverview(!overview.classList.contains("is-open")));
      overviewClose.addEventListener("click", () => setOverview(false));
      overviewScrim.addEventListener("click", () => setOverview(false));
      speakerToggle.addEventListener("click", () => setSpeaker(!speakerPanel.classList.contains("is-open")));
      speakerClose.addEventListener("click", () => setSpeaker(false));
      speakerScrim.addEventListener("click", () => setSpeaker(false));
      overviewItems.forEach(item => { item.addEventListener("click", () => { setOverview(false); go(Number(item.dataset.jump) - 1); }); });

      let scrollFrame = 0;
      window.addEventListener("scroll", () => {
        if (scrollFrame) return;
        scrollFrame = window.requestAnimationFrame(() => {
          scrollFrame = 0;
          const rootStyles = getComputedStyle(document.documentElement);
          const reserve = Number.parseFloat(rootStyles.getPropertyValue("--site-nav-reserve")) || 112;
          const breathingRoom = Number.parseFloat(rootStyles.getPropertyValue("--space-4")) || 16;
          const anchor = reserve + breathingRoom;
          const nearest = slides.reduce((best, slide, slideIndex) => {
            const distance = Math.abs(slide.getBoundingClientRect().top - anchor);
            return distance < best.distance ? { slideIndex, distance } : best;
          }, { slideIndex: index, distance: Number.POSITIVE_INFINITY });
          if (navigationTarget !== null) {
            if (nearest.slideIndex !== navigationTarget) return;
            navigationTarget = null;
          }
          if (nearest.slideIndex !== index) {
            index = nearest.slideIndex;
            render();
          }
        });
      }, { passive: true });

      document.addEventListener("keydown", event => {
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
        if (speakerPanel.classList.contains("is-open")) {
          if (event.key === "Escape") { event.preventDefault(); setSpeaker(false); return; }
          if (event.key === "Tab") trapFocus(event, speakerPanel);
          return;
        }
        if (overview.classList.contains("is-open")) {
          if (event.key === "Escape" || event.key.toLowerCase() === "o") {
            event.preventDefault();
            setOverview(false);
            return;
          }
          if (event.key === "Tab") trapFocus(event, overview);
          return;
        }
        if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); go(index + 1); }
        if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); go(index - 1); }
        if (event.key === "Home") { event.preventDefault(); go(0); }
        if (event.key === "End") { event.preventDefault(); go(total - 1); }
        if (event.key.toLowerCase() === "o") { event.preventDefault(); setOverview(!overview.classList.contains("is-open")); }
        if (event.key === "Escape" && overview.classList.contains("is-open")) { event.preventDefault(); setOverview(false); }
      });

      window.addEventListener("hashchange", () => {
        const match = window.location.hash.match(/slide-(\d+)/);
        if (match) {
          const requestedSlide = Number.parseInt(match[1], 10);
          index = Math.max(0, Math.min(total - 1, requestedSlide - 1));
          render();
          document.getElementById(`slide-${index + 1}`).scrollIntoView({ behavior: "auto", block: "start" });
        }
      });

      render({ syncUrl: hasInitialSlideHash });
      if (hasInitialSlideHash) {
        navigationTarget = index;
        window.requestAnimationFrame(() => {
          document.getElementById(`slide-${index + 1}`).scrollIntoView({ behavior: "auto", block: "start" });
        });
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    })();
