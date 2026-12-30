export function toPascalCase(str: string): string {
  return str
    .split(/[-_]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("");
}

// Names become directory/file names and are interpolated into generated
// source, so an argument must obey the same rule the interactive prompt
// enforces. Component names also become class names, hence the leading
// letter; project names may start with a digit.
const PROJECT_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COMPONENT_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function isValidProjectName(name: string): boolean {
  return PROJECT_NAME.test(name);
}

export function isValidComponentName(name: string): boolean {
  return COMPONENT_NAME.test(name);
}

export function assertValidComponentName(name: string, kind: string): void {
  if (!isValidComponentName(name)) {
    throw new Error(
      `${kind} name can only contain lowercase letters, numbers, and hyphens, and must start with a letter`
    );
  }
}
