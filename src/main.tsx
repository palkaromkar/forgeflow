import { createRoot } from 'react-dom/client';
import './style.css';
import App from './App.tsx';
import { platform } from './platform.ts';
import { KEY } from './save.ts';
void platform.load(KEY).then(saved => createRoot(document.getElementById('root')!).render(<App saved={saved} />));
