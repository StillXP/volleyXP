// CSS Modules, which Vite compiles into styles.css (decision record 0065).
declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
