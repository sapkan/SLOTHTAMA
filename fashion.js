// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  // Coordinates in the painted textile atlas. Keep keys stable when reordering the Boutique.
  const slots = {
    outfit: 'Top',
    layer: 'Outerwear',
    pants: 'Bottoms',
    shoes: 'Shoes',
    hat: 'Hat',
    accessory: 'Accessory',
  };
  const collections = [
    [
      'paper',
      'Dark Avant-Garde',
      'Paper Night',
      ['Ash jersey', 'Fold coat', 'Leather joggers', 'Platforms', 'Felt cap', 'Silver bar'],
      ['star-cloak', 'goggles', 'comet-silk'],
    ],
    [
      'briar',
      'Dark Romance Goth',
      'Briar Hour',
      ['Rose blouse', 'Laced velvet', 'Wine bloomers', 'Button boots', 'Lace bonnet', 'Pearl drop'],
      ['berry', 'witch', 'velvet-hammock', 'tiara'],
    ],
    [
      'plum',
      'Eclectic Luxe',
      'Plum Radio',
      ['Peach silk', 'Pocket blazer', 'Plum velvet', 'Loafers', 'Tilted beret', 'Honey frames'],
      ['koi', 'cranberry', 'royal', 'crown'],
    ],
    [
      'grove',
      'Free Spirit',
      'Apricot Grove',
      ['Crochet pullover', 'Suede vest', 'Apricot skirt', 'Suede slippers', 'Sage wrap', 'Amber beads'],
      ['daisy', 'sunflower', 'bee', 'fireflies'],
    ],
    [
      'bus',
      'Street and Hip-Hop',
      'Last Bus',
      ['Orange hoodie', 'Varsity denim', 'Ink cargos', 'Court sneakers', 'Cobalt beanie', 'Silver chain'],
      ['headphones', 'coffee', 'plum-quilt'],
    ],
    [
      'peach',
      'New Prep',
      'Peach Doubles',
      ['Rugby knit', 'Trail vest', 'Blue pleats', 'Hikers', 'Peach visor', 'Lemon tie'],
      ['boater', 'glasses', 'trail', 'puddle-boots'],
    ],
    [
      'blue',
      'Going Out',
      'Blue Hour',
      ['Sequin shell', 'Feather shrug', 'Satin slip', 'Midnight flats', 'Plume band', 'Silver links'],
      ['halo', 'starlit', 'porthole'],
    ],
    [
      'snow',
      'Winter Atelier',
      'First Snow',
      ['Cable sweater', 'Wool coat', 'Camel wool', 'Lined boots', 'Pom hat', 'Wine scarf'],
      ['alpine', 'lantern', 'aurora'],
    ],
  ].map(([key, category, name, names, catalog], tile) => ({
    key,
    category,
    name,
    catalog,
    tile,
    pieces: Object.fromEntries(
      Object.keys(slots).map((slot, i) => [slot, { id: key + '-' + slot, slot, name: names[i], tile }])
    ),
  }));
  const pieces = new Map(collections.flatMap(c => Object.values(c.pieces).map(p => [p.id, p])));
  function look(collection) {
    return Object.fromEntries(Object.values(collection.pieces).map(p => [p.slot, p.id]));
  }
  // Never mutate inventory, equipped slots or a saved outfit while trying things on.
  function change(look, slot, id) {
    const next = { ...look };
    if (id) next[slot] = id;
    else delete next[slot];
    return next;
  }
  globalThis.SlothFashion = { collections, slots, pieces, look, change };
})();
