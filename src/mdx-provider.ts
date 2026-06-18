/**
 * mdx-provider.ts – MDX providerImportSource.
 *
 * MDX ruft useMDXComponents() auf, um Komponenten für JSX-Tags aufzulösen.
 * Wir importieren alle registrierten .vue-Komponenten und geben sie zurück.
 */

// Dynamisch alle registrierten Komponenten importieren
const _components: Record<string, any> = {};

export function useMDXComponents(): Record<string, any> {
  return _components;
}

/**
 * Registriert eine Komponente zur Laufzeit.
 * Wird von getComponentImports() in mdx-plugin aufgerufen –
 * der generierte Code ruft registerComponent() nach jedem import auf.
 */
export function registerComponent(name: string, component: any): void {
  _components[name] = component;
}
