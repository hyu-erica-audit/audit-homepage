import { app } from "./firebase.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-storage.js";

export const storage = getStorage(app);
