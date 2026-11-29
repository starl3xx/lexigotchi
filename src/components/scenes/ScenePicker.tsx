"use client";
/**
 * Pick a word's scene: every scene as a still thumbnail (the card's art in its frame, in the
 * word's rarity), the word's own one marked, and the locked ones shown with what opens them
 * (lib/scenes: each face that opens by words, and how many words spelled it takes). A Shop scene
 * the player has bought is picked in the main grid like any other; unowned Shop scenes they can
 * buy appear in an "In the Shop" section underneath (each with its name and price on separate
 * lines) and open that item in the Shop, shown on the word being dressed (game/useShop,
 * sheets/ShopItemSheet). The gift-only face is listed only for a player it was given to. Used by
 * the scene sheet (from the Today stage, or from an opened word's card).
 */
import type { Tier } from "@/lib/economy";
import { wordsNotice, wordsToOpen } from "@/lib/scenes";
import { usdcLabel } from "@/lib/shop/rules";
import { splitPickerScenes } from "@/lib/shop/scenes";
import { NETWORK } from "@/lib/onchain/network";
import { Lock, ShoppingBag } from "../game/ui/icons";
import { useGame } from "../game/state";
import { useShopScenes } from "../game/useShop";
import { SceneThumb } from "./SceneFrame";
import { useSceneUnlock, useWordScene } from "./useWordScene";

export function ScenePicker({ word, tier }: { word: string; tier?: Tier }) {
  const g = useGame();
  const { scene, set } = useWordScene(word);
  const spelled = useSceneUnlock();
  const shop = useShopScenes();
  // A face that needs a record (a Shop face, or the gift-only face) is listed only when the player
  // has it, or can buy it now: one that nobody can get (the Shop hasn't listed it, or is switched
  // off; the gift hasn't been sent to them) isn't shown at all. Already-purchased Shop faces stay
  // in `pickable` above and are never duplicated in `inShop`. Until what they have is known, none
  // is offered for sale (lib/shop/scenes, splitPickerScenes / shopSceneOffer).
  const { pickable, inShop } = splitPickerScenes({
    bought: shop.bought,
    known: shop.known,
    giftsKnown: shop.giftsKnown,
    onSale: shop.onSale,
    showing: scene,
  });
  // What to aim for next (lib/scenes, wordsNotice). While the count isn't known nothing is locked
  // (useSceneUnlock), so there is nothing to say.
  const notice = spelled.known ? wordsNotice(spelled.count, shop.bought) : null;
  return (
    <div className="space-y-3">
      {notice && (
        <p className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-ink/30 px-3 py-2 text-center text-sm text-ink/70">
          <Lock weight="fill" className="shrink-0" />
          <span>{notice}</span>
        </p>
      )}
      <div role="radiogroup" aria-label={`${word}’s card face`} className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {pickable.map((s) => {
          const on = scene === s.id;
          // A face that opens by words is open once the player has spelled enough, or while the
          // count isn't known, or when it was given to them (a gift is a gift: the Bookshelf was
          // the Shop's, and the console could give it). Every other face that reaches here is
          // theirs: a free one, or one their profile has (bought or gifted).
          const need = wordsToOpen(s.id);
          const open = need === null || !spelled.known || spelled.count >= need || shop.bought.has(s.id);
          return (
            <button
              key={s.id}
              role="radio"
              aria-checked={on}
              disabled={!open}
              title={open ? s.blurb : `Spell ${need} words to unlock this face`}
              onClick={() => set(s.id)}
              className={`cel-sm relative flex flex-col gap-1 rounded-xl p-1 text-left disabled:cursor-not-allowed ${on ? "bg-ink text-paper ink-latch" : "press bg-card"}`}
            >
              <span className={`card-corner block overflow-hidden border-2 border-ink ${open ? "" : "opacity-45 grayscale"}`}>
                <SceneThumb scene={s.id} tier={tier} word={word} />
              </span>
              <span className="flex min-w-0 items-center gap-1 px-0.5 text-xs font-medium">
                {!open && <Lock weight="fill" size={11} className="shrink-0" aria-label="locked" />}
                <span className="truncate">{s.name}</span>
              </span>
              {/* Each locked face says its own count: the line above names only the next one. A line
                  of its own, because beside the name it cut "Trophy Case" short on a narrow tile
                  (the sheet's four columns on a computer are 125 px each). */}
              {!open && <span className="px-0.5 text-xs text-ink/70">Spell {need} words</span>}
            </button>
          );
        })}
      </div>
      {inShop.length > 0 && (
        <div className="space-y-1.5 border-t-2 border-ink/15 pt-2.5">
          <p className="flex items-center gap-1.5 px-0.5 text-xs font-medium text-ink/70">
            <ShoppingBag weight="fill" size={11} className="shrink-0 text-candy-ink" aria-hidden />
            <span>In the Shop</span>
          </p>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {inShop.map(({ scene: s, item: forSale }) => {
              const price = usdcLabel(forSale.priceUsdc, NETWORK.isTestnet);
              // In the Shop, not bought: the tile goes to the Shop's Card faces and opens the
              // face's own view there, on this word. `nav` closes this sheet; the item's view opens
              // in its place.
              return (
                <button
                  key={s.id}
                  type="button"
                  title={`${s.blurb} In the Shop for ${price}.`}
                  aria-label={`${s.name}, in the Shop for ${price}`}
                  onClick={() => {
                    g.nav("shop", "faces");
                    g.openSheet({ kind: "shopItem", id: forSale.id, word });
                  }}
                  className="cel-sm press relative flex flex-col gap-1 rounded-xl bg-card p-1 text-left"
                >
                  <span className="card-corner block overflow-hidden border-2 border-ink">
                    <SceneThumb scene={s.id} tier={tier} word={word} />
                  </span>
                  <span className="truncate px-0.5 text-xs font-medium">{s.name}</span>
                  {/* Price on its own line: beside the name it crushed Shop face titles on a narrow
                      tile (the sheet's four columns on a computer are 125 px each). */}
                  <span className="truncate px-0.5 text-xs text-ink/70">{price}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
