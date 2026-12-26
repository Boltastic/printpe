export const local = process.env.NEXT_PUBLIC_USE_EMULATORS === "true";
export const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || (local ? "demo-key" : ""),
  authDomain: "printpe1529.firebaseapp.com",
  projectId: local ? "demo-printpe" : "printpe1529",
  storageBucket: local
    ? "demo-printpe.appspot.com"
    : "printpe1529.firebasestorage.app",
  messagingSenderId: "893789795591",
  appId: "1:893789795591:web:3feacd6f498691469fc1a2",
};
