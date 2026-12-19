import { create } from "zustand";
import { parts, key } from "./model";
import { housePart, readHouse, persistHouse, plots } from "./house";
const makeEditor = (availableParts, initialModel = {}, maxHistory = 100) =>
  create((set) => ({
    id: availableParts[0][0],
    layer: 0,
    color: "#ac91ff",
    recent: ["#ac91ff", "#73daca"],
    mode: "add",
    model: initialModel,
    past: [],
    future: [],
    zoom: 1,
    view: 0,
    choose: (id) => set({ id, layer: 0 }),
    change: (values) => set(values),
    edit: (pos, remove) =>
      set((s) => {
        const size = availableParts.find((p) => p[0] === s.id)[2];
        if (
          !pos ||
          pos.some((v, i) => !Number.isInteger(v) || v < 0 || v >= size[i])
        )
          return {};
        const k = key(...pos),
          cells = { ...s.model[s.id] },
          color = remove ? undefined : s.color;
        if (cells[k] === color) return {};
        if (remove) delete cells[k];
        else cells[k] = color;
        return {
          model: { ...s.model, [s.id]: cells },
          past: [...s.past.slice(1 - maxHistory), s.model],
          future: [],
          recent: remove
            ? s.recent
            : [color, ...s.recent.filter((c) => c !== color)].slice(0, 2),
        };
      }),
    undo: () =>
      set((s) =>
        s.past.length
          ? {
              model: s.past.at(-1),
              past: s.past.slice(0, -1),
              future: [...s.future, s.model],
            }
          : {},
      ),
    redo: () =>
      set((s) =>
        s.future.length
          ? {
              model: s.future.at(-1),
              future: s.future.slice(0, -1),
              past: [...s.past, s.model],
            }
          : {},
      ),
  }));
import { writeLocal, notify } from "./network";
let localModel = {};
try {
  localModel = JSON.parse(localStorage.getItem("tg.character.v1")) || {};
} catch {}
export const useEditor = makeEditor(parts, localModel);
useEditor.subscribe((state, previous) => {
  if (state.model !== previous.model)
    try {
      writeLocal("tg.character.v1", JSON.stringify(state.model));
    } catch {
      notify("Не удалось сохранить персонажа в браузере");
    }
});
const initial = readHouse();
export const useHouse = makeEditor([housePart], { house: initial.cells }, 12);
export const useBuilding = create((set) => ({
  cells: initial.cells,
  plot: initial.plot,
  save(cells) {
    const plot = Object.keys(cells).length ? useBuilding.getState().plot : null;
    persistHouse(cells, plot);
    set({ cells, plot });
  },
  claim(plot) {
    if (!plots.some((p) => p.id === plot)) return;
    const cells = useBuilding.getState().cells;
    persistHouse(cells, plot);
    set({ plot });
  },
}));
export const itemPart = ["item", "Предмет", [20, 20, 20]];
export const useItem = makeEditor([itemPart], { item: {} }, 32);
