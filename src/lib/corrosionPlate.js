// What the corrosion page's 3D plate shows: the thickness a plate loses over a service life at the predicted rate and at the cautious
// upper estimate. Rate x years, nothing more: uniform corrosion on one face at a constant rate, which the caption states. Pure, and
// checked by corrosionPlate.test.mjs.
//   predLog  the model's prediction, log10(mm/yr);  hw  the 90% half-width in log10 units (the page's cautious estimate is predLog + hw)

export const THICKNESS = { min: 0.5, max: 50, start: 6 } // mm
export const YEARS = { min: 1, max: 100, start: 10 }

export function plateLoss(predLog, hw, years, thickness) {
  const rate = 10 ** predLog
  const rateHi = 10 ** (predLog + hw)
  const loss = rate * years
  const lossHi = rateHi * years
  return {
    rate, rateHi, loss, lossHi, years, thickness,
    left: Math.max(0, thickness - loss), // metal left at the predicted rate
    leftHi: Math.max(0, thickness - lossHi), // metal left at the cautious upper estimate
    through: loss >= thickness, throughHi: lossHi >= thickness,
    yearsThrough: thickness / rate, yearsThroughHi: thickness / rateHi, // years until the plate is eaten through
  }
}

// A plain number for the caption: two significant figures, no exponent below 1e5.
export function mm(x) {
  if (x === 0) return '0'
  if (x >= 100) return Math.round(x).toLocaleString()
  return Number(x.toPrecision(2)).toString()
}
