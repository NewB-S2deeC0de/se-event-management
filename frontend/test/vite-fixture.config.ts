import {defineConfig} from 'vite';
import base from '../vite.config';
// Ignore all .env files; orchestration supplies only fake fixture settings.
export default defineConfig({...base, envDir:false});
