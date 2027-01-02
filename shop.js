// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const { createItemPhysics } =
    typeof module === 'object' ? require('./item-physics') : globalThis.SlothItemPhysics;

  // CSS rotates about the box center. Use that same center for grip points,
  // desktop hit regions and the work-area margins, even after a display change.
  function geometry(item, position, area) {
    const radians = ((position.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const width = Math.min(item.width, area.width);
    const height = Math.min(item.height, area.height);
    const spanX = Math.abs(cos) * width + Math.abs(sin) * height;
    const spanY = Math.abs(sin) * width + Math.abs(cos) * height;
    const scale = Math.min(1, spanX ? area.width / spanX : 1, spanY ? area.height / spanY : 1);
    const halfX = (spanX * scale) / 2;
    const halfY = (spanY * scale) / 2;
    const cx = area.x + Math.max(halfX, Math.min(area.width - halfX, position.x * area.width));
    const cy = area.y + Math.max(halfY, Math.min(area.height - halfY, position.y * area.height));
    return {
      rect: {
        x: cx - (width * scale) / 2,
        y: cy - (height * scale) / 2,
        width: width * scale,
        height: height * scale,
      },
      bounds: { x: cx - halfX, y: cy - halfY, width: halfX * 2, height: halfY * 2 },
      cx,
      cy,
      cos,
      sin,
      radians,
      flipped: position.flipped,
    };
  }

  function itemRect(item, position, area) {
    return geometry(item, position, area).rect;
  }

  function placementAt(item, point, area, rotation = 0) {
    const { cx, cy } = geometry(
      item,
      {
        x: area.width ? (point.x - area.x) / area.width : 0.5,
        y: area.height ? (point.y - area.y) / area.height : 0.5,
        rotation,
      },
      area
    );
    return {
      x: area.width ? (cx - area.x) / area.width : 0.5,
      y: area.height ? (cy - area.y) / area.height : 0.5,
    };
  }

  function placedSurface(item, placement, area) {
    if (!item.surface) return null;
    const { rect, cx, cy, cos, sin, radians } = geometry(item, placement, area);
    function project(point) {
      const dx = (point.x - 0.5) * rect.width * (placement.flipped ? -1 : 1);
      const dy = (point.y - 0.5) * rect.height;
      return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
    }
    return {
      id: `placed:${placement.id}`,
      start: project(placement.flipped ? item.surface.end : item.surface.start),
      end: project(placement.flipped ? item.surface.start : item.surface.end),
      angle: item.surface.angle + radians,
    };
  }

  // Paint once at high resolution. The same material is used in the catalog,
  // on the desktop and in the placement preview.
  function paintItem(document, item) {
    const canvas = document.createElement('canvas');
    canvas.width = item.width * 3;
    canvas.height = item.height * 3;
    const ctx = canvas.getContext('2d');
    ctx.scale(3, 3);
    ctx.lineCap = 'round';
    let seed = 308;
    function random() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function shade(x1, y1, x2, y2, colors) {
      const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
      colors.forEach((color, i) => {
        gradient.addColorStop(i / (colors.length - 1), color);
      });
      return gradient;
    }
    function stroke(path, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
    function fill(path, color) {
      ctx.fillStyle = color;
      ctx.fill(path);
    }
    function oval(x, y, rx, ry, color, angle = 0) {
      const path = new Path2D();
      path.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
      fill(path, color);
    }
    function texture(path, horizontal) {
      ctx.save();
      ctx.clip(path);
      for (let i = 0; i < (item.width * item.height) / 2; i++) {
        const x = random() * item.width;
        const y = random() * item.height;
        const size = horizontal ? 0.2 + random() * 3 : 0.2 + random() * 0.4;
        oval(x, y, size, random() * 0.42, random() > 0.5 ? '#ffebc92e' : '#1f181535', (random() - 0.5) * 0.3);
      }
      ctx.restore();
    }

    if (item.appearance === 'branch') {
      const underside = item.height * item.surface.start.y;
      const fork = new Path2D('M96 24 Q106 12 140 4 L142 7 Q122 13 114 22 Z');
      fill(fork, shade(116, 9, 120, 18, ['#c3ab8e', '#71543c', '#372b25']));
      texture(fork, true);
      // Straight underside between the grip endpoints, with an irregular upper ridge.
      const bark = new Path2D(
        `M6 16 Q39 19 62 16 T121 18 Q145 15 168 20 L166 32 L148 ${underside} H24 L5 31 Z`
      );
      fill(bark, shade(0, 15, 0, underside, ['#a69274', '#b69e7a', '#826349', '#695039', '#3e3026']));
      ctx.save();
      ctx.clip(bark);
      for (let i = 0; i < 100; i++) {
        const x = random() * item.width;
        const y = 16 + random() * 18;
        const crack = new Path2D();
        crack.moveTo(x, y);
        crack.quadraticCurveTo(
          x + random() * 9,
          y + 4 * random() - 2,
          x + random() * 31,
          y + random() * 3 - 1.5
        );
        stroke(crack, i % 3 ? '#3426197a' : '#e4ce985e', 0.35 + random() * 0.9);
      }
      ctx.restore();
      texture(bark, true);
      for (let i = 0; i < 95; i++) {
        const x = 13 + random() * 135;
        const y = 17 + 2 * Math.sin(x / 14) + random() * 1.7;
        oval(x, y, random() * 3, random() * 1.9, i % 2 ? '#88905e91' : '#c1c59799');
      }
      oval(163, 26, 4.5, 6.5, '#8b704f');
      oval(163, 26, 3.5, 5.5, '#b5986b');
      oval(163, 26, 2.2, 4.2, '#98744d');
      oval(162, 25.5, 1.4, 3, '#bea274');
    } else if (item.appearance === 'plant') {
      const pot = new Path2D('M14 47 H45 L41 71 Q29 75 18 71 Z');
      fill(pot, shade(13, 0, 46, 0, ['#98563c', '#d69268', '#b16645', '#743922']));
      texture(pot, false);
      const rim = new Path2D('M12 46 Q30 49 47 46 V52 Q30 55 12 52 Z');
      fill(rim, shade(12, 0, 47, 0, ['#ac6952', '#df9970', '#b17047', '#713821']));
      oval(29, 46, 17, 3.5, '#493321');
      for (const tilt of [-0.81, 0.75, -0.34, 0.27, 0.03, -0.99, 1.02, -0.59, 0.51]) {
        ctx.save();
        ctx.translate(29, 46);
        ctx.rotate(tilt);
        const length = 42 - Math.abs(tilt) * 13;
        const stem = new Path2D();
        stem.moveTo(0, 0);
        stem.quadraticCurveTo(-2, -length / 2, 0, -length);
        stroke(stem, '#526439', 0.85);
        for (let i = 1; i <= 9; i++) {
          const spread = (1 - i / 12) * 5;
          for (const sign of [-1, 1]) {
            const green = sign > 0 ? '#46623a' : '#81a05a';
            oval(-1 + sign * spread * 0.72, (-i * length) / 10, spread + 0.6, 1.2, green, -0.63 * sign);
          }
        }
        ctx.restore();
      }
    } else if (item.appearance === 'cushion') {
      const pillow = new Path2D('M4 4 C19 7 52 0 75 4 Q71 17 77 34 Q42 41 3 35 Q9 24 4 4 Z');
      fill(pillow, shade(31, 2, 35, 39, ['#657047', '#9da778', '#849063', '#495634', '#343a24']));
      texture(pillow, false);
      const seam = new Path2D('M6 32 Q38 37 74 32');
      stroke(seam, '#384229', 1.3);
      ctx.setLineDash([1, 2]);
      stroke(seam, '#c5c19c', 0.65);
    } else if (item.appearance === 'sun-patch') {
      ctx.translate(item.width / 2, item.height / 2);
      ctx.scale(item.width / item.height, 1);
      const light = ctx.createRadialGradient(0, 0, 1, 0, 0, item.height / 2);
      light.addColorStop(0, '#fff4bbc9');
      light.addColorStop(0.47, '#fadb8fad');
      light.addColorStop(0.78, '#f1ba4f52');
      light.addColorStop(1, '#ffc04400');
      oval(0, 0, 42, 42, light);
      for (let k = 0; k < 50; k++) {
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * 33;
        oval(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.28, 0.48, '#fffbd3ac');
      }
    } else if (item.appearance.endsWith('-plush')) {
      const honey = item.appearance === 'honey-plush';
      const coat = honey ? ['#f6d392', '#c79153', '#795035'] : ['#cccfac', '#919f77', '#475140'];
      function fleece(x, y, rx, ry, tilt = 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);
        const nap = ctx.createRadialGradient(-rx * 0.25, -ry * 0.4, 0.5, 0, 0, Math.max(rx, ry));
        coat.forEach((color, i) => {
          nap.addColorStop(i * 0.5, color);
        });
        oval(0, 0, rx, ry, nap);
        for (let k = 0; k < rx * ry * 4; k++) {
          const angle = random() * Math.PI * 2;
          const r = Math.sqrt(random());
          oval(
            rx * r * Math.cos(angle),
            ry * r * Math.sin(angle),
            0.24,
            0.55,
            random() > 0.5 ? '#fff5cc54' : '#45332138',
            angle
          );
        }
        ctx.restore();
      }
      oval(24, 51, 20, 2.6, '#402f242f');
      fleece(24.5, 36, 13, 15);
      oval(24.5, 36, 8, 9, '#ead7acb0');
      for (const side of [-1, 1]) {
        fleece(24.5 + side * 14, 33, 5, 10, -0.49 * side);
        fleece(24.5 + side * 10, 46, 7.4, 7, 0.15 * side);
        oval(24.5 + side * 10, 47, 4.7, 4.2, '#e9d2a9');
        fleece(24.5 + side * 12, 8, 6.5, 6.4);
        oval(24.5 + side * 12, 8.6, 3.7, 3.6, '#d2b391');
      }
      fleece(24.5, 17, 16.5, 13.8);
      oval(24.5, 21, 6.8, 5.1, '#e6cea6');
      oval(24.5, 19, 2.7, 1.7, '#4c372a');
      stroke(new Path2D('M24.5 20 V22 Q22.8 24 21 22 M24.5 22 Q26 24 28 22'), '#59392a', 0.8);
      for (const x of [18, 31]) {
        oval(x, 15.5, 1.24, 1.38, '#34271e');
        oval(x - 0.34, 15.1, 0.31, 0.33, '#fff3ce');
      }
    }
    return canvas;
  }

  function createShop({
    root,
    stage,
    controls,
    items,
    dispatch,
    onRegionsChanged,
    onSurfacesChanged,
    onDone,
    overPet,
    onPetPointer,
  }) {
    const document = root.ownerDocument;
    items = items.filter(item => !item.slot);
    const catalog = new Map(items.map(item => [item.id, item]));
    let save;
    let layout;
    let edit;
    let editMode = false;
    let pending = false;
    let toolbarSize;
    const past = [];
    const future = [];
    let listKey;
    let sceneKey;
    const physics = createItemPhysics();
    const scene = new Map();
    let sceneRects = [];
    let preview;
    let drag;
    let live;
    let marked;
    let lastTap;
    let savingRest = false;
    const catalogList = document.createElement('ul');
    const placedList = document.createElement('ul');
    const coins = document.createElement('p');
    const feedback = document.createElement('p');
    const editHelp = document.createElement('p');
    const editName = document.createElement('strong');
    const editError = document.createElement('p');

    function button(text, onClick) {
      const result = document.createElement('button');
      result.type = 'button';
      result.textContent = text;
      result.addEventListener('click', onClick);
      return result;
    }

    function heading(text, group) {
      const result = document.createElement('h3');
      result.className = group;
      result.textContent = text;
      return result;
    }

    function styleRect(element, { rect, radians, flipped }) {
      Object.assign(element.style, {
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        transform: `rotate(${radians}rad)${flipped ? ' scaleX(-1)' : ''}`,
      });
    }

    const textures = new Map();
    function art(item, thumbnail = false) {
      const element = document.createElement('div');
      element.className = thumbnail ? 'shop-thumbnail' : `placed-art placed-art--${item.appearance}`;
      element.setAttribute('aria-hidden', 'true');
      // Isolate the small item canvases from the full-display pet canvas CSS.
      if (element.attachShadow) {
        if (!textures.has(item.id)) textures.set(item.id, paintItem(document, item));
        const texture = textures.get(item.id);
        const canvas = document.createElement('canvas');
        canvas.width = texture.width;
        canvas.height = texture.height;
        canvas.style.display = 'block';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.objectFit = thumbnail ? 'contain' : 'fill';
        canvas.getContext('2d').drawImage(texture, 0, 0);
        element.attachShadow({ mode: 'closed' }).append(canvas);
      }
      return element;
    }

    function redrawPreview() {
      if (!preview || !edit || edit.type === 'remove') return;
      const item = catalog.get(edit.itemId);
      const shape = geometry(item, edit, layout.area);
      styleRect(preview, shape);
      if (!drag) positionToolbar(shape);
    }

    function positionToolbar(shape) {
      if (!toolbarSize) return;
      const { x, y, width, height } = layout.area;
      const { width: w, height: h } = toolbarSize;
      const inset = 10;
      const leftEdge = x + inset;
      const rightEdge = x + width - w - inset;
      const topEdge = y + Math.min(74, height / 3);
      const bottomEdge = y + height - h - inset;
      const bounds = shape.bounds;
      const below = bounds.y + bounds.height + inset;
      const above = bounds.y - h - inset;
      let left = shape.cx - w / 2;
      let top = below;
      if (below > bottomEdge) {
        if (above >= topEdge) top = above;
        else {
          left = shape.cx < x + width / 2 ? bounds.x + bounds.width + inset : bounds.x - w - inset;
          top = shape.cy - h / 2;
        }
      }
      controls.style.left = Math.max(leftEdge, Math.min(rightEdge, left)) + 'px';
      controls.style.top = Math.max(topEdge, Math.min(bottomEdge, top)) + 'px';
    }

    function renderControls() {
      controls.hidden = !edit;
      stage.classList.toggle('shop-stage--editing', Boolean(edit && edit.type !== 'remove'));
      if (!edit) return;
      const item = catalog.get(edit.itemId);
      editName.textContent = edit.type === 'remove' ? `Put away ${item.name}?` : item.name;
      const removing = edit.type === 'remove';
      editHelp.textContent = removing
        ? 'Returns to your inventory.'
        : edit.buyFor != null
          ? `A new copy costs ${edit.buyFor} coins.`
          : '';
      editHelp.hidden = !editHelp.textContent;
      rotationControl.hidden = removing;
      flip.hidden = removing;
      duplicate.hidden = remove.hidden = edit.type !== 'move';
      done.hidden = removing || edit.buyFor != null;
      flip.setAttribute('aria-pressed', String(Boolean(edit.flipped)));
      for (const control of [flip, duplicate, remove, done]) control.disabled = pending;
      rotation.disabled = pending;
      rotation.value = String(edit.rotation);
      rotationValue.textContent = `${edit.rotation}°`;
      confirm.textContent = removing ? 'Put away' : edit.buyFor != null ? 'Buy & place' : 'Confirm';
      confirm.disabled = pending;
      cancelButton.disabled = pending;
      const { width, height } = layout.area;
      const inset = Math.min(12, width / 4, height / 4);
      const top = Math.min(74, height / 3);
      controls.style.maxWidth = `${Math.max(0, width - 2 * inset)}px`;
      controls.style.maxHeight = `${Math.max(0, height - top - inset)}px`;
      toolbarSize = controls.getBoundingClientRect();
      positionToolbar(geometry(item, edit, layout.area));
    }

    function descriptor(placement, area) {
      const item = catalog.get(placement.itemId);
      const { cx, cy, rect, bounds, radians, cos, sin } = geometry(item, placement, area);
      const body = {
        id: placement.id,
        itemId: item.id,
        x: cx,
        y: cy,
        key: JSON.stringify([placement, area]),
        fixed: Boolean(item.surface) || item.id === 'sun-patch',
        hw: bounds.width / 2,
        hh: bounds.height / 2,
      };
      if (item.surface) {
        // Painted oak has an upper ridge at ~17/45 of the texture height.
        body.railSpec = {
          offset: rect.height * (17 / 45 - 0.5),
          half: rect.width * 0.46,
          cos,
          sin,
          radians,
        };
      }
      return body;
    }

    function displayPosition(placement) {
      const body = physics.get(placement.id);
      if (!body || (body.fixed && !body.held)) return placement;
      const area = layout.area;
      return { ...placement, x: (body.x - area.x) / area.width, y: (body.y - area.y) / area.height };
    }

    function stepItems(dt) {
      if (!layout?.active) return;
      if (!physics.step(dt, layout.area)) {
        void persistSettled();
        return;
      }
      for (const [id, entry] of scene) {
        const body = physics.get(id);
        const { shape, element } = entry;
        if (shape.cx === body.x && shape.cy === body.y) continue;
        shape.cx = body.x;
        shape.cy = body.y;
        shape.bounds.x = body.x - body.hw;
        shape.bounds.y = body.y - body.hh;
        element.style.left = body.x - shape.rect.width / 2 + 'px';
        element.style.top = body.y - shape.rect.height / 2 + 'px';
      }
      onRegionsChanged();
    }

    async function persistSettled() {
      if (live || pending || edit || savingRest || !save || !layout?.active) return;
      const { area } = layout;
      for (const placement of save.placed) {
        const body = physics.get(placement.id);
        if (!body || body.fixed || body.held || body.vx || body.vy) continue;
        const x = (body.x - area.x) / area.width;
        const y = (body.y - area.y) / area.height;
        if (Math.abs(x - placement.x) < 0.002 && Math.abs(y - placement.y) < 0.002) continue;
        savingRest = true;
        try {
          await request({
            type: 'move',
            id: placement.id,
            x,
            y,
            ...(placement.rotation ? { rotation: placement.rotation } : {}),
            ...(placement.flipped ? { flipped: true } : {}),
          });
        } catch (error) {
          feedback.textContent = error.message;
        } finally {
          savingRest = false;
        }
        return;
      }
    }

    function getTargets() {
      return Array.from(scene, ([id, { shape, item }]) => ({
        id,
        itemId: item.id,
        x: shape.cx,
        y: shape.cy,
      }));
    }

    function renderScene() {
      scene.clear();
      preview = undefined;
      sceneRects = [];
      const elements = [];
      if (layout?.active && save) {
        for (const placement of save.placed) {
          const item = catalog.get(placement.itemId);
          if (!item) continue;
          const shape = geometry(item, displayPosition(placement), layout.area);
          const element = art(item);
          styleRect(element, shape);
          scene.set(placement.id, { element, shape, item });
          if (!edit) {
            element.classList.add('placed-art--live');
            if (editMode) element.classList.add('placed-art--selectable');
            element.setAttribute('role', 'button');
            element.setAttribute('aria-label', `Move ${item.name}`);
            element.setAttribute('aria-hidden', 'false');
            element.tabIndex = 0;
            element.addEventListener('pointerdown', event => {
              if (event.button !== 0 || pending) return;
              // Items sit above the sloth. A click on his body belongs to him,
              // even when an item rectangle covers that spot.
              if (!editMode && overPet?.(event)) {
                event.stopPropagation();
                onPetPointer?.('down', event);
                return;
              }
              event.stopPropagation();
              if (editMode) {
                begin('move', item.id, placement);
                startDrag(event, shape.cx - event.clientX, shape.cy - event.clientY);
                return;
              }
              startLiveDrag(event, placement, shape);
            });
            element.addEventListener('pointermove', event => {
              if (onPetPointer?.('owns', event)) onPetPointer('move', event);
              else moveLiveDrag(event);
            });
            for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
              element.addEventListener(type, event => {
                if (onPetPointer?.('owns', event)) onPetPointer('up', event);
                else endLiveDrag(event);
              });
            }
            element.addEventListener('keydown', event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                begin('move', item.id, placement);
              }
            });
          }
          if (marked === placement.id) {
            const putAway = button('×', () => putAwayMarked(placement));
            putAway.className = 'placed-put-away';
            putAway.setAttribute('aria-label', `Put away ${item.name}`);
            putAway.style.left = `${shape.bounds.x + shape.bounds.width - 10}px`;
            putAway.style.top = `${shape.bounds.y - 10}px`;
            elements.push(putAway);
            sceneRects.push({
              x: shape.bounds.x + shape.bounds.width - 22,
              y: shape.bounds.y - 22,
              width: 28,
              height: 28,
            });
          }
          if (edit?.id === placement.id) element.classList.add('placed-art--source');
          elements.push(element);
          sceneRects.push(shape.bounds);
        }
        if (edit && edit.type !== 'remove') {
          preview = art(catalog.get(edit.itemId));
          preview.classList.add('placed-art--draft');
          redrawPreview();
          elements.push(preview);
        }
      }
      stage.replaceChildren(...elements);
    }

    function changeEdit(next) {
      edit = next;
      drag = undefined;
      editError.textContent = '';
      renderControls();
      renderScene();
      onRegionsChanged();
    }

    function begin(type, itemId, placement) {
      if (!layout?.active || pending) return;
      const { x, y, width, height } = layout.area;
      const position = placement
        ? displayPosition(placement)
        : placementAt(catalog.get(itemId), { x: x + width * 0.5, y: y + height * 0.55 }, layout.area);
      changeEdit({
        type,
        itemId,
        id: placement?.id,
        x: position.x,
        y: position.y,
        rotation: placement?.rotation || 0,
        flipped: !!placement?.flipped,
      });
      confirm.focus({ preventScroll: true });
    }

    function cancel() {
      if (edit) changeEdit(null);
    }

    async function request(action) {
      const result = await dispatch(action);
      if (!result?.ok) throw new Error(result?.error || 'The change could not be saved.');
      return result.save;
    }

    async function shopAction(action, control) {
      if (control.disabled) return;
      control.disabled = true;
      feedback.textContent = '';
      try {
        await request(action);
      } catch (error) {
        feedback.textContent = error.message;
        control.disabled = false;
      }
    }

    async function replay(source, destination, undoing) {
      if (!source.length || pending || edit || !layout?.active) return false;
      const change = source.at(-1);
      const from = undoing ? change.after : change.before;
      const to = undoing ? change.before : change.after;
      const action = !to
        ? { type: 'remove', id: from.id }
        : from
          ? { type: 'move', ...to }
          : { type: 'place', ...to, restoreId: to.id, index: change.index };
      pending = true;
      onRegionsChanged();
      try {
        await request(action);
        destination.push(source.pop());
        feedback.textContent = '';
        return true;
      } catch (error) {
        feedback.textContent = error.message;
        return false;
      } finally {
        pending = false;
        onRegionsChanged();
      }
    }

    async function commit(finish = false) {
      if (!edit || pending) return;
      const currentEdit = edit;
      const { type, itemId, id, x, y } = currentEdit;
      const action =
        type === 'place' ? { type, itemId, x, y } : type === 'move' ? { type, id, x, y } : { type, id };
      if (type !== 'remove' && currentEdit.rotation) action.rotation = currentEdit.rotation;
      if (type !== 'remove' && currentEdit.flipped) action.flipped = true;
      if (currentEdit.buyFor != null) action.buyFor = currentEdit.buyFor;
      const placements = save.placed;
      const index = type === 'place' ? placements.length : placements.findIndex(item => item.id === id);
      const before = placements[index];
      pending = true;
      editError.textContent = '';
      renderControls();
      try {
        const next = await request(action);
        if (next) {
          const after = type === 'remove' ? undefined : next.placed[index];
          past.push({ before, after, index });
          if (past.length > 100) past.shift();
          future.length = 0;
        }
        if (edit === currentEdit) {
          if (finish) editMode = false;
          cancel();
          if (finish) onDone?.();
        }
      } catch (error) {
        if (edit === currentEdit) {
          editError.textContent = error.message;
          onRegionsChanged();
        }
      } finally {
        pending = false;
        renderControls();
        onRegionsChanged();
      }
    }

    const rotationControl = document.createElement('label');
    const rotationName = document.createElement('span');
    rotationName.textContent = 'Rotate';
    const rotationValue = document.createElement('output');
    const rotation = document.createElement('input');
    rotation.type = 'range';
    rotation.min = '-45';
    rotation.max = '45';
    rotation.step = '1';
    rotation.setAttribute('aria-label', 'Rotate item in degrees');
    rotation.addEventListener('input', () => {
      if (!edit || pending || edit.type === 'remove') return;
      edit.rotation = Number(rotation.value);
      rotationValue.textContent = `${edit.rotation}°`;
      const { x, y, width, height } = layout.area;
      updatePosition({ x: x + edit.x * width, y: y + edit.y * height });
    });
    rotationControl.append(rotationName, rotation, rotationValue);
    const flip = button('Flip', () => {
      edit.flipped = !edit.flipped;
      flip.setAttribute('aria-pressed', String(edit.flipped));
      redrawPreview();
    });
    const duplicate = button('Duplicate', () => {
      const item = catalog.get(edit.itemId);
      const area = layout.area;
      const shift = edit.x > 0.5 ? -1 : 1;
      const position = placementAt(
        item,
        {
          x: area.x + edit.x * area.width + (item.width + 12) * shift,
          y: area.y + edit.y * area.height,
        },
        area,
        edit.rotation
      );
      const copy = { ...edit, type: 'place', id: undefined, ...position };
      if (!save.inventory[item.id]) copy.buyFor = item.price;
      changeEdit(copy);
      confirm.focus({ preventScroll: true });
    });
    const remove = button('Delete', () => {
      changeEdit({ ...edit, type: 'remove' });
      cancelButton.focus({ preventScroll: true });
    });
    const done = button('Done', () => commit(true));
    const confirm = button('Confirm', () => commit());
    const cancelButton = button('Cancel', cancel);
    controls.classList.add('shop-placement-controls');
    controls.hidden = true;
    editError.setAttribute('role', 'alert');
    controls.append(
      editName,
      editHelp,
      rotationControl,
      flip,
      duplicate,
      remove,
      cancelButton,
      confirm,
      done,
      editError
    );
    confirm.className = 'shop-confirm';
    cancelButton.className = 'shop-cancel';
    done.className = 'shop-done';
    remove.className = 'shop-delete';
    feedback.setAttribute('role', 'status');
    root.classList.add('sloth-shop');
    catalogList.className = 'sloth-shop-list group-items';
    placedList.className = 'sloth-shop-list group-build';
    stage.classList.add('shop-stage');
    coins.className = 'shop-coins';
    root.append(
      coins,
      feedback,
      heading('Habitat', 'group-items'),
      catalogList,
      heading('Placed items', 'group-build'),
      placedList
    );

    function buildList() {
      coins.textContent = `${save.stats.coins} coins`;
      const rows = [];
      for (const item of items) {
        const row = document.createElement('li');
        const title = document.createElement('strong');
        const description = document.createElement('p');
        const owned = save.inventory[item.id] || 0;
        title.textContent = item.name;
        const count = document.createElement('span');
        count.className = 'shop-stock';
        count.textContent = `${owned} owned`;
        description.textContent = item.description;
        const buy = button(`Buy · ${item.price} coins`, () =>
          shopAction({ type: 'buy', itemId: item.id }, buy)
        );
        buy.disabled = save.stats.coins < item.price;
        buy.setAttribute('aria-label', `Buy ${item.name} for ${item.price} coins`);
        row.append(art(item, true), title, count, description);
        const place = button('Place', () => begin('place', item.id));
        place.disabled = !owned;
        place.setAttribute('aria-label', `Place ${item.name}`);
        if (owned) {
          // Transfer capture to the scene only once the drag threshold is
          // crossed. A normal click still opens the centered draft.
          let start;
          place.classList.add('shop-draggable');
          place.addEventListener('pointerdown', event => {
            if (event.button !== 0 || pending) return;
            start = { id: event.pointerId, x: event.clientX, y: event.clientY };
            place.setPointerCapture?.(start.id);
          });
          place.addEventListener('pointermove', event => {
            if (
              !start ||
              start.id !== event.pointerId ||
              Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5
            )
              return;
            start = null;
            begin('place', item.id);
            startDrag(event, 0, 0);
            updatePosition({ x: event.clientX, y: event.clientY });
          });
          for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            place.addEventListener(event, () => {
              start = null;
            });
          }
        }
        row.append(buy, place);
        rows.push(row);
      }
      catalogList.replaceChildren(...rows);
      const placements = [];
      for (const placement of save.placed) {
        const item = catalog.get(placement.itemId);
        if (!item) continue;
        const row = document.createElement('li');
        const title = document.createElement('strong');
        title.textContent = item.name;
        const move = button('Move', () => begin('move', item.id, placement));
        const remove = button('Put away', () => begin('remove', item.id, placement));
        move.setAttribute('aria-label', `Move ${item.name}`);
        remove.setAttribute('aria-label', `Put away ${item.name}`);
        row.append(title, move, remove);
        placements.push(row);
      }
      if (!placements.length) {
        const empty = document.createElement('li');
        empty.textContent = 'No placed items yet.';
        placements.push(empty);
      }
      placedList.replaceChildren(...placements);
    }

    function updatePosition(point) {
      if (!edit || pending || edit.type === 'remove') return;
      Object.assign(edit, placementAt(catalog.get(edit.itemId), point, layout.area, edit.rotation));
      redrawPreview();
    }

    function startLiveDrag(event, placement, shape) {
      if (live || pending || edit) return;
      event.preventDefault?.();
      live = {
        id: event.pointerId,
        placement,
        dx: shape.cx - event.clientX,
        dy: shape.cy - event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        lastX: shape.cx,
        lastY: shape.cy,
        at: performance.now(),
      };
      event.currentTarget?.setPointerCapture?.(event.pointerId);
      physics.hold(placement.id);
      onRegionsChanged();
    }

    function moveLiveDrag(event) {
      if (!live || live.id !== event.pointerId || !layout?.active) return;
      if (Math.hypot(event.clientX - live.startX, event.clientY - live.startY) > 5) live.moved = true;
      if (!live.moved) return;
      const item = catalog.get(live.placement.itemId);
      const point = { x: event.clientX + live.dx, y: event.clientY + live.dy };
      const next = placementAt(item, point, layout.area, live.placement.rotation);
      const shape = geometry(item, { ...live.placement, ...next }, layout.area);
      const now = performance.now();
      physics.moveHeld(live.placement.id, shape.cx, shape.cy, Math.max(0.008, (now - live.at) / 1000));
      live.lastX = shape.cx;
      live.lastY = shape.cy;
      live.at = now;
      const entry = scene.get(live.placement.id);
      if (entry) {
        entry.shape = shape;
        styleRect(entry.element, shape);
      }
      onRegionsChanged();
    }

    async function endLiveDrag(event) {
      if (!live || live.id !== event.pointerId) return;
      const dragState = live;
      live = undefined;
      physics.release(dragState.placement.id);
      if (!dragState.moved) {
        const now = performance.now();
        if (lastTap && lastTap.id === dragState.placement.id && now - lastTap.at < 380) {
          marked = dragState.placement.id;
          lastTap = undefined;
        } else {
          lastTap = { id: dragState.placement.id, at: now };
          if (marked && marked !== dragState.placement.id) marked = undefined;
        }
        renderScene();
        onRegionsChanged();
        return;
      }
      marked = undefined;
      const item = catalog.get(dragState.placement.itemId);
      const next = placementAt(
        item,
        { x: dragState.lastX, y: dragState.lastY },
        layout.area,
        dragState.placement.rotation
      );
      try {
        await request({
          type: 'move',
          id: dragState.placement.id,
          x: next.x,
          y: next.y,
          ...(dragState.placement.rotation ? { rotation: dragState.placement.rotation } : {}),
          ...(dragState.placement.flipped ? { flipped: true } : {}),
        });
      } catch (error) {
        feedback.textContent = error.message;
      }
      onRegionsChanged();
    }

    async function putAwayMarked(placement) {
      marked = undefined;
      if (!placement?.id || !save?.placed.some(item => item.id === placement.id)) {
        renderScene();
        onRegionsChanged();
        return;
      }
      try {
        await request({ type: 'remove', id: placement.id });
      } catch (error) {
        feedback.textContent = error.message;
      }
      renderScene();
      onRegionsChanged();
    }

    function startDrag(event, dx, dy) {
      if (drag || !edit || pending || edit.type === 'remove') return;
      event.preventDefault?.();
      drag = { id: event.pointerId, dx, dy };
      stage.setPointerCapture?.(drag.id);
      confirm.focus({ preventScroll: true });
    }

    stage.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return;
      startDrag(event, 0, 0);
      updatePosition({ x: event.clientX, y: event.clientY });
    });
    stage.addEventListener('pointermove', event => {
      if (drag && drag.id !== undefined && event.pointerId === drag.id) {
        updatePosition({ x: event.clientX + drag.dx, y: event.clientY + drag.dy });
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      stage.addEventListener(type, event => {
        if (drag && drag.id === event.pointerId) {
          drag = undefined;
          redrawPreview();
          onRegionsChanged();
        }
      });
    }
    controls.addEventListener('keydown', event => {
      if (!edit || pending) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
      }
      if (event.target === rotation) return;
      const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const delta = deltas[event.key];
      if (delta && edit) {
        event.preventDefault();
        const { x, y, width, height } = layout.area;
        updatePosition({ x: x + edit.x * width + delta[0] * 5, y: y + edit.y * height + delta[1] * 5 });
      }
    });

    function update(nextSave, nextLayout) {
      save = nextSave;
      const oldDisplay = layout?.displayId;
      layout = nextLayout;
      if (!layout?.active || layout.displayId !== oldDisplay) {
        editMode = false;
        cancel();
      }

      if (!save) return;
      const newListKey = JSON.stringify([save.stats.coins, save.inventory, save.equipped, save.placed]);
      if (newListKey !== listKey) {
        buildList();
        listKey = newListKey;
      }

      const nextSceneKey = JSON.stringify([layout?.active, layout?.area, save.placed]);
      if (nextSceneKey !== sceneKey) {
        sceneKey = nextSceneKey;
        const placements = layout?.active ? save.placed.filter(p => catalog.has(p.itemId)) : [];
        physics.reset(placements.map(p => descriptor(p, layout.area)));
        renderScene();
        renderControls();
        onSurfacesChanged();
        onRegionsChanged();
      }
    }

    function coversDesktop() {
      if (!layout?.active) return false;
      if (live) return true;
      if (!save) return false;
      return save.placed.some(placement => {
        const body = physics.get(placement.id);
        return Boolean(body && !body.fixed && (body.held || body.vx || body.vy));
      });
    }

    function getRegions() {
      if (!layout?.active) return [];
      const regions = sceneRects.slice();
      if (coversDesktop()) regions.push(layout.area);
      if (edit) {
        const { x, y, width, height } = controls.getBoundingClientRect();
        regions.push({ x, y, width, height });
        if (edit.type !== 'remove') regions.push(layout.area);
      }
      return regions;
    }

    function getSurfaces() {
      if (!layout?.active || !save) return [];
      return save.placed.flatMap(placement => {
        const item = catalog.get(placement.itemId);
        const surface = item && placedSurface(item, displayPosition(placement), layout.area);
        return surface ? [surface] : [];
      });
    }

    return {
      undo: () => replay(past, future, true),
      redo: () => replay(future, past, false),
      canUndo: () => !pending && !edit && past.length > 0,
      canRedo: () => !pending && !edit && future.length > 0,
      update,
      getRegions,
      coversDesktop,
      getSurfaces,
      getTargets,
      stepItems,
      isEditing: () => editMode || Boolean(edit),
      isPlacing: () => Boolean(edit),
      setEditMode(enabled) {
        if (!enabled) cancel();
        editMode = enabled;
        renderScene();
        onRegionsChanged();
      },
      cancel,
    };
  }

  const api = { createShop, itemRect, placementAt, placedSurface, paintItem };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothShop = api;
})();
