import tseslint from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
export default tseslint.config({ignores:['dist']},...tseslint.configs.recommended,{files:['src/**/*.{ts,tsx}'],plugins:{'react-hooks':hooks},rules:{...hooks.configs.recommended.rules,'react-hooks/set-state-in-effect':'off','react-hooks/refs':'off','react-hooks/preserve-manual-memoization':'off','@typescript-eslint/no-explicit-any':'off'}})
