/**
 * The Shop's scenes (lib/shop/scenes, decisions.md #41): what grants a paid scene, and which are on
 * sale. Money rides on the first rule, so every way to NOT be granted one is held here.
 */
import { describe, it, expect } from "vitest";
import { boughtScenes, sceneOfItem, sceneSale, scenesOnSale, shopSceneOffer, splitPickerScenes } from "@/lib/shop/scenes";
import type { ItemMeta, RegistryItem } from "@/lib/shop/rules";
import { GIFT_SCENES, SCENE_IDS, SHOP_SCENES } from "@/lib/scenes";

const meta = (kind: string, art: string | null, name = "x"): ItemMeta => ({ name, kind: kind as ItemMeta["kind"], art });
const item = (id: number, more: Partial<RegistryItem> = {}): RegistryItem => ({ id, priceUsdc: 3_000_000n, start: 0, end: 0, maxSupply: 0, sold: 0, active: true, ...more });
const NOW = 1_800_000_000;

describe("what a Shop item is", () => {
  it("is a Shop scene only when its row says scene and names one", () => {
    expect(sceneOfItem(meta("scene", "space"))).toBe("space");
    expect(sceneOfItem(meta("scene", "seafloor"))).toBe("seafloor");
    expect(sceneOfItem(meta("scene", "rooftop"))).toBe("rooftop");
    expect(sceneOfItem(meta("scene", "zengarden"))).toBe("zengarden");
    expect(sceneOfItem(meta("scene", "synthwave"))).toBe("synthwave");
    expect(sceneOfItem(meta("scene", "gondola"))).toBe("gondola");
    // the owner's plan, 2026-11-29: "Shop ($5 USDC each): Outer space, Sea floor, Night rooftop, Zen
    // garden, Synthwave, Gondola". Which of the six the Shop LISTS is a `shop_items` row and his
    // transaction, never this list: an unlisted face is on sale to nobody (scenesOnSale, below).
    expect([...SHOP_SCENES]).toEqual(["space", "seafloor", "rooftop", "zengarden", "synthwave", "gondola", "harborsunset"]);
  });

  it("is no scene with no row (the test network's placeholder item), another kind, or no art", () => {
    expect(sceneOfItem(null)).toBeNull();
    expect(sceneOfItem(undefined)).toBeNull();
    expect(sceneOfItem(meta("costume", "space"))).toBeNull();
    expect(sceneOfItem(meta("scene", null))).toBeNull();
    expect(sceneOfItem(meta("scene", ""))).toBeNull();
  });

  it("can't sell a free face, one that opens by words, a retired one, or a name that isn't a face", () => {
    for (const art of ["stock", "darkstock", "stage", "bookshelf", "writersdesk", "bedtime", "winterhill", "trophy", "marquee", "telephonewire", "spring", "winter", "portrait", "Space", "space ", "Zen Garden", "moonbase"])
      expect(sceneOfItem(meta("scene", art)), art).toBeNull();
  });

  it("never sells the gift-only face: a row that names it grants nothing and puts nothing on sale", () => {
    expect([...GIFT_SCENES]).toEqual(["holidays2026", "newyear2027"]);
    for (const gift of GIFT_SCENES) {
      expect(sceneOfItem(meta("scene", gift)), gift).toBeNull();
      const metaOf = () => meta("scene", gift);
      // bought, and still not theirs: only a gift row gives it (lib/db/gifts)
      expect(boughtScenes(new Map([[1, 3]]), metaOf).size, gift).toBe(0);
      expect(scenesOnSale([item(1)], metaOf, NOW).size, gift).toBe(0);
    }
    // and the only faces an item can ever be are the Shop's own
    for (const id of SCENE_IDS) expect(sceneOfItem(meta("scene", id)) !== null, id).toBe(SHOP_SCENES.includes(id));
  });
});

describe("what a profile has bought", () => {
  const rows = new Map<number, ItemMeta>([
    [1, meta("scene", "space")],
    [2, meta("scene", "seafloor")],
    [3, meta("costume", "hat")],
  ]);
  const metaOf = (id: number) => rows.get(id) ?? null;

  it("is the Shop scenes of the items in its wardrobe", () => {
    expect([...boughtScenes(new Map([[1, 1]]), metaOf)]).toEqual(["space"]);
    expect([...boughtScenes(new Map([[1, 2], [2, 1]]), metaOf)].sort()).toEqual(["seafloor", "space"]);
  });

  it("is nothing for an empty wardrobe, an item with no row, a costume, or a count of zero", () => {
    expect(boughtScenes(new Map(), metaOf).size).toBe(0);
    expect(boughtScenes(new Map([[9, 1]]), metaOf).size).toBe(0); // the placeholder "Test item"
    expect(boughtScenes(new Map([[3, 1]]), metaOf).size).toBe(0);
    expect(boughtScenes(new Map([[1, 0]]), metaOf).size).toBe(0);
  });
});

describe("the Shop scenes on sale", () => {
  const rows = new Map<number, ItemMeta>([
    [1, meta("scene", "space")],
    [2, meta("scene", "space")],
    [3, meta("scene", "rooftop")],
  ]);
  const metaOf = (id: number) => rows.get(id) ?? null;

  it("are the scenes of items that can be bought right now, the cheapest item for each", () => {
    const onSale = scenesOnSale([item(1, { priceUsdc: 5_000_000n }), item(2, { priceUsdc: 3_000_000n }), item(3)], metaOf, NOW);
    expect([...onSale.keys()].sort()).toEqual(["rooftop", "space"]);
    expect(onSale.get("space")?.id).toBe(2);
  });

  it("leave out an item that is off, not started, ended, sold out, or not a scene", () => {
    const off = [item(1, { active: false }), item(3, { start: NOW + 60 })];
    expect(scenesOnSale(off, metaOf, NOW).size).toBe(0);
    const gone = [item(1, { end: NOW - 1 }), item(3, { maxSupply: 10, sold: 10 })];
    expect(scenesOnSale(gone, metaOf, NOW).size).toBe(0);
    expect(scenesOnSale([item(7)], metaOf, NOW).size).toBe(0);
  });
});

describe("what the scene picker offers", () => {
  it("lets a player pick a scene they have, on sale or not", () => {
    expect(shopSceneOffer({ bought: true, known: true, onSale: true, showing: false })).toBe("pick");
    expect(shopSceneOffer({ bought: true, known: true, onSale: false, showing: false })).toBe("pick");
  });

  it("offers one for sale only on a positive answer that they don't have it", () => {
    expect(shopSceneOffer({ bought: false, known: true, onSale: true, showing: false })).toBe("buy");
    expect(shopSceneOffer({ bought: false, known: true, onSale: false, showing: false })).toBeNull();
  });

  it("never offers one for sale while what they have isn't known (Bugbot on #235: the Shop answers before the wardrobe)", () => {
    expect(shopSceneOffer({ bought: false, known: false, onSale: true, showing: false })).toBeNull();
    // the one their word is showing stays in the list, as picked
    expect(shopSceneOffer({ bought: false, known: false, onSale: true, showing: true })).toBe("pick");
  });

  it("lists the gift-only face only for a player it was given to, and never for sale (the picker passes onSale false)", () => {
    expect(shopSceneOffer({ bought: true, known: true, onSale: false, showing: false })).toBe("pick");
    // a positive "not given": it isn't in the picker at all
    expect(shopSceneOffer({ bought: false, known: true, onSale: false, showing: false })).toBeNull();
    // the gifts can't be read: it stays only where their word is showing it (unknown is not "no")
    expect(shopSceneOffer({ bought: false, known: false, onSale: false, showing: true })).toBe("pick");
    expect(shopSceneOffer({ bought: false, known: false, onSale: false, showing: false })).toBeNull();
  });
});

describe("whether the Shop sells a scene to a player", () => {
  it("sells it once: no Buy for a scene they have", () => {
    expect(sceneSale({ known: true, bought: true, checking: false })).toBe("have");
  });

  it("sells it on a positive answer that they don't have it", () => {
    expect(sceneSale({ known: true, bought: false, checking: false })).toBe("sell");
  });

  it("doesn't sell it while that is being read, or couldn't be", () => {
    expect(sceneSale({ known: false, bought: false, checking: true })).toBe("checking");
    expect(sceneSale({ known: false, bought: false, checking: false })).toBe("unknown");
  });
});

describe("splitting the face picker into pickable and In the Shop", () => {
  const onSale = new Map([
    ["space" as const, item(2, { priceUsdc: 5_000_000n })],
    ["seafloor" as const, item(3, { priceUsdc: 5_000_000n })],
    ["synthwave" as const, item(4, { priceUsdc: 5_000_000n })],
  ]);

  it("puts already-purchased Shop faces above in pickable and never duplicates them in In the Shop", () => {
    const { pickable, inShop } = splitPickerScenes({
      bought: new Set(["space"]),
      known: true,
      giftsKnown: true,
      onSale,
      showing: "bedtime",
    });
    const pickIds = pickable.map((s) => s.id);
    const shopIds = inShop.map((x) => x.scene.id);
    expect(pickIds).toContain("space");
    expect(pickIds).not.toContain("seafloor");
    expect(pickIds).not.toContain("synthwave");
    expect(shopIds).toEqual(["seafloor", "synthwave"]);
    // disjoint: no face appears in both lists
    expect(pickIds.filter((id) => shopIds.includes(id))).toEqual([]);
  });

  it("leaves In the Shop empty when the player owns every listed Shop face", () => {
    const { pickable, inShop } = splitPickerScenes({
      bought: new Set(["space", "seafloor", "synthwave"]),
      known: true,
      giftsKnown: true,
      onSale,
      showing: "space",
    });
    expect(pickable.map((s) => s.id)).toEqual(expect.arrayContaining(["space", "seafloor", "synthwave"]));
    expect(inShop).toEqual([]);
  });

  it("never lists unowned Shop faces while the wardrobe isn't known, and keeps a gifted face above", () => {
    const loading = splitPickerScenes({
      bought: new Set(),
      known: false,
      giftsKnown: true,
      onSale,
      showing: "space",
    });
    expect(loading.pickable.map((s) => s.id)).toContain("space");
    expect(loading.inShop).toEqual([]);

    const gifted = splitPickerScenes({
      bought: new Set(["holidays2026"]),
      known: true,
      giftsKnown: true,
      onSale,
      showing: "stock",
    });
    expect(gifted.pickable.map((s) => s.id)).toContain("holidays2026");
    expect(gifted.inShop.map((x) => x.scene.id)).toEqual(["space", "seafloor", "synthwave"]);
  });
});
