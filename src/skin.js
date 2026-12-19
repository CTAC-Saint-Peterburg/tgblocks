import { parts, key } from "./model";
const skin = "#bd835e",
  hair = "#44343a",
  jacket = "#df8752",
  dark = "#333d52",
  boots = "#4a3940",
  teal = "#63bdb3";
export const standardSkin = Object.fromEntries(
  parts.map(([id, , [w, h, d]]) => {
    const cells = {};
    for (let x = 0; x < w; x++)
      for (let y = 0; y < h; y++)
        for (let z = 0; z < d; z++) {
          let c = dark;
          if (id === "head") {
            c = skin;
            if (y >= 6 || z === 0 || (y >= 3 && (x === 0 || x === 7))) c = hair;
            if (y === 4 && (z === 7 || x === 0 || x === 7)) c = dark;
            if (
              z === 7 &&
              (y === 4 || y === 5) &&
              ((x >= 1 && x <= 2) || (x >= 5 && x <= 6))
            )
              c = teal;
            if (z === 7 && y === 1 && (x === 3 || x === 4)) c = "#975f4e";
          } else if (id === "torso") {
            c = jacket;
            if (y <= 1) c = boots;
            if (z === 3 && (x === 3 || x === 4)) c = dark;
            if (y >= 10) c = teal;
            if (z === 0 && x > 0 && x < 7 && y > 2 && y < 10)
              c = y === 8 ? "#d9b17c" : "#85604d";
          } else if (id.endsWith("Arm"))
            c = y < 3 ? skin : y === 3 ? dark : y === 8 ? "#f4c996" : jacket;
          else c = y < 3 ? boots : y === 3 ? "#637182" : dark;
          cells[key(x, y, z)] = c;
        }
    return [id, cells];
  }),
);
