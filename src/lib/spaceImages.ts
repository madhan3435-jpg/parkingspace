/** Lightweight, bundled illustrations used when a space partner has not uploaded photos. */
export function defaultParkingImage(carCapacity?: number | null, bikeCapacity?: number | null): string {
  const cars = Number(carCapacity ?? 0) > 0;
  const bikes = Number(bikeCapacity ?? 0) > 0;
  if (cars && bikes) return "/images/parking-both.svg";
  if (bikes) return "/images/parking-bike.svg";
  return "/images/parking-car.svg";
}

export function parkingImage(images: string[] | null | undefined, carCapacity?: number | null, bikeCapacity?: number | null): string {
  return images?.[0] || defaultParkingImage(carCapacity, bikeCapacity);
}
