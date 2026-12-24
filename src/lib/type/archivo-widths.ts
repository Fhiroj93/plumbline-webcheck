/**
 * How wide every letter of Archivo is, in thousandths of the type size, at three settings of its
 * width axis. Measured once in a browser. With this table a line can be fitted with plain maths, on
 * the server too, so nothing jumps while the page loads.
 *
 * Each value is two characters long in base 36, in the order of LETTERS.
 */
export const LETTERS = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~’“”–…·×°éèüöäñç©";

export const WIDTHS = {
  "600/62": "3h6x93cq9piads539d9da9di5k6o5k7bba9qbabaaubib9a0azb96464dididiawilcwcwdrdsc9arefdq64aydnarhwdteqcpeqdgc4c5dickiod3dach8n7b8ndi9c4cb9b6amb6b26cahb05d5aar5cgpb1b5b6b66w9p6eb19hf1ag9f9q9f599fdi5a8y8y8mgp5udib4b2b2b1b5b9b1amfj",
  "600/100": "5k84ccg7f1quk96u9x9xbbho8c998c8afzg0g0g0g1fzg0g0g0fz9c9chohohoh1rqjpjmk1k8iogxm2kc7ug9jbfungkclqimlqjxijh7k4inqij2ithm9f8a9fhoe35yfgggf7ggfl87gfg8706yf370nxg8gmgggga2f18qg7epl2f6epe5ay6tayho7sdededwqt99hob4flflg7gmfgg8f7l8",
  "600/125": "8w8ubzkjiiubpp689p9pbzk08obk8o8il1imkxl5kgl4l7j7lil78o8ok0k0k0ixz9p8ovqapyo2lxs5qt9mjfp7jvuwqtsanssapknmmmq8o0x4penxn6918i91k0hf7okjk9k5k9kob8k9jw7s7qj27sv9jwkqk9k9c6iichjwi5r0j0i5hj998799k07vduduhdppbmk0b4kokojwkqkjjwk5n7",
  "800/62": "3976a4dcahjkeu5ja5a5a9e55w6o5w7jbva1blbsbibubvakbjbv6565e5e5e5bdivdwdee1dzckazese06rbudxbfite4f3d4f3ducmcqdrd5jjdjdccv9t7j9te5a052bubrb7brbi73b2bm5w5xbw5whfbnbmbrbr7mah7cbnalgibjaga8a65ha6e55i9q9q8mho5ue5b4bibibnbmbubnb7fz",
  "800/100": "598qd5hdg3rcmo7baeaebbi18u998u8ehdhdhdhdhehdhdhdhdhd9a9ai1i1i1h0rxkqkpkwkzjfhtmnlv95hilehbpelvmijemikujdirlrk9r7kgkciya68ea6i1eu7ah4hlh0hlh79ghkhh807ygy80q1hhhnhlhlbbg3aphhfynvh0fyevav7davi17rdsdsdwrc99i1b4h7h7hhhnh4hhh0ls",
  "800/125": "8g9yeil1jqvgrt7qababbzkg9pbk9p8klujjlrlxlplxlzk6mblz9k9pkgkgkgjvytpxpeq6pxnzm7s4rhadkeqfkyvwrgs5nxs5pwo3nkqwp4xpq4pinta08ka0kgi78vlkl9lfl9locllakz8r8pkd8rwekzlpl9l9dcjqdxkzjmtyl8jmica385a3kg8hfhfhhdsybmkgb4lolokzlplkkzlfmo",
} as const;
