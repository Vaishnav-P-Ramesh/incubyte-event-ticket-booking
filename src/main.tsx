import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource-variable/instrument-sans';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);
