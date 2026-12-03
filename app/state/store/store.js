import { configureStore } from './configureStore';
import { installEditGuard } from '../../dice/editMode';

const store = configureStore();
// Mouse mode keeps the sheet's editors shut (see dice/editMode.js).
installEditGuard(store);

export default store;
