// Older route records retain their saved destination; display the current brand.
export function destinationLabel(value: string): string {
  return /^little\s+routes(?:\s+nursery)?$/i.test(value.trim()) ? "Ilama Preschool" : value;
}
