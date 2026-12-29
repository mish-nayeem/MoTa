// The Worker Cloudflare runs. All of the work is in handler.js.
import{createHandler}from"./handler.js";
export default{fetch:createHandler()};
