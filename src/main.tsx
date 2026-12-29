import { createRoot } from 'react-dom/client';
import './style.css';
import App from './App.tsx';
import { Defs } from './Art.tsx';
import { platform } from './platform.ts';
import { KEY } from './save.ts';
void platform.load(KEY).then(saved => createRoot(document.getElementById('root')!).render(<><svg aria-hidden="true" width="0" height="0" className="absolute"><Defs /></svg><App saved={saved} /></>));
