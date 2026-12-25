export function useTheme() {
  const { store, state } = useColorMode({ storageKey: 'app-color-scheme' })
  return { store, state }
}
