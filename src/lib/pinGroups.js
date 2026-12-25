// Pins that would touch are drawn as one, with a number. Pure.
export function groupPins(pins, apart) {
  const groups = [];
  for (const pin of pins) {
    const near = groups.find((group) => Math.hypot(group.x - pin.x, group.y - pin.y) < apart);
    if (near) near.members.push(pin);
    else groups.push({ x: pin.x, y: pin.y, members: [pin] });
  }
  return groups;
}
