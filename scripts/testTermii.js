import { checkTermiiBalance } from "../utils/termii.js";

const testTermii = async () => {
  try {
    const balance = await checkTermiiBalance();

    console.log("Termii connection successful!");
    console.log("Account balance:", balance);
  } catch (error) {
    console.error("Termii connection failed:", error.message);
  }
};

testTermii();
