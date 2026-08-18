import API from "./api.js";

// Redirect flow: create the order server-side, then send the browser to
// PayPal's approval page. On return, handlePayPalReturn() captures + grants.
export async function redirectToPayPal(item) {
  const { approveUrl } = await API.payCreateOrder(item);
  if (approveUrl) { window.location.href = approveUrl; return true; }
  return false;
}
