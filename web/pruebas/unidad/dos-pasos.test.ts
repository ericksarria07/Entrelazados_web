// Verificación en dos pasos: TOTP y códigos de respaldo (lib/dos-pasos-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CANTIDAD_RESPALDO,
  aBase32,
  codigoCorreo,
  codigoTotp,
  deBase32,
  enlaceOtpauth,
  normalizarRespaldo,
  nuevoSecreto,
  nuevosCodigosRespaldo,
  pareceRespaldo,
  pasoActual,
  verificarTotp,
} from "../../lib/dos-pasos-reglas.ts";

// Secreto del RFC 6238 (apéndice B): "12345678901234567890" en ASCII
const SECRETO_RFC = aBase32(Buffer.from("12345678901234567890"));

test("base32 de ida y vuelta (también en minúsculas, con espacios o guiones)", () => {
  assert.equal(SECRETO_RFC, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(deBase32(SECRETO_RFC).toString(), "12345678901234567890");
  assert.equal(deBase32("gezd gnbv-gy3t qojq gezd gnbv gy3t qojq").toString(), "12345678901234567890");
  assert.throws(() => deBase32("1890"));
});

test("TOTP coincide con los vectores del RFC 6238 (SHA-1, últimos 6 dígitos)", () => {
  const vectores: [number, string][] = [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ];
  for (const [segundos, esperado] of vectores) assert.equal(codigoTotp(SECRETO_RFC, Math.floor(segundos / 30)), esperado, String(segundos));
});

test("acepta el paso actual y uno antes o después, no más", () => {
  const ahora = 1_800_000_000_000;
  const paso = pasoActual(ahora);
  for (const d of [-1, 0, 1]) assert.equal(verificarTotp(SECRETO_RFC, codigoTotp(SECRETO_RFC, paso + d), null, ahora), paso + d);
  for (const d of [-2, 2]) assert.equal(verificarTotp(SECRETO_RFC, codigoTotp(SECRETO_RFC, paso + d), null, ahora), null);
});

test("un paso ya usado (o anterior) no sirve otra vez", () => {
  const ahora = 1_800_000_000_000;
  const paso = pasoActual(ahora);
  const codigo = codigoTotp(SECRETO_RFC, paso);
  assert.equal(verificarTotp(SECRETO_RFC, codigo, paso, ahora), null);
  assert.equal(verificarTotp(SECRETO_RFC, codigo, paso - 1, ahora), paso);
  assert.equal(verificarTotp(SECRETO_RFC, codigoTotp(SECRETO_RFC, paso - 1), paso - 1, ahora), null);
});

test("el código se limpia de espacios y guiones; lo demás no vale", () => {
  const ahora = 1_800_000_000_000;
  const codigo = codigoTotp(SECRETO_RFC, pasoActual(ahora));
  assert.notEqual(verificarTotp(SECRETO_RFC, `${codigo.slice(0, 3)} ${codigo.slice(3)}`, null, ahora), null);
  assert.notEqual(verificarTotp(SECRETO_RFC, `${codigo.slice(0, 3)}-${codigo.slice(3)}`, null, ahora), null);
  for (const malo of ["", "12345", "1234567", "abcdef", null, undefined]) assert.equal(verificarTotp(SECRETO_RFC, malo, null, ahora), null);
});

test("secreto nuevo: 160 bits en base32", () => {
  const s = nuevoSecreto();
  assert.match(s, /^[A-Z2-7]{32}$/);
  assert.equal(deBase32(s).length, 20);
  assert.notEqual(s, nuevoSecreto());
});

test("enlace otpauth:// para el QR", () => {
  const url = new URL(enlaceOtpauth("ABC234", "ana@correo.com"));
  assert.equal(url.protocol, "otpauth:");
  assert.equal(url.host, "totp");
  assert.equal(decodeURIComponent(url.pathname), "/EntreLazados:ana@correo.com");
  assert.equal(url.searchParams.get("secret"), "ABC234");
  assert.equal(url.searchParams.get("issuer"), "EntreLazados");
  assert.equal(url.searchParams.get("digits"), "6");
  assert.equal(url.searchParams.get("period"), "30");
});

test("código por correo: 6 dígitos", () => {
  for (let i = 0; i < 50; i++) assert.match(codigoCorreo(), /^\d{6}$/);
});

test("códigos de respaldo: 8, distintos, sin letras que se confunden", () => {
  const codigos = nuevosCodigosRespaldo();
  assert.equal(codigos.length, CANTIDAD_RESPALDO);
  assert.equal(new Set(codigos).size, CANTIDAD_RESPALDO);
  for (const c of codigos) assert.match(c, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
});

test("un código de respaldo se reconoce escrito de varias formas", () => {
  for (const forma of ["ABCD-EFGH", "abcd-efgh", "abcd efgh", " ABCDEFGH "]) assert.equal(normalizarRespaldo(forma), "ABCD-EFGH");
  for (const malo of ["ABC-DEFG", "ABCD-EFGH-1", "ABCD_EFGH", "", null]) assert.equal(normalizarRespaldo(malo), null);
  assert.equal(pareceRespaldo("ABCD-2345"), true);
  assert.equal(pareceRespaldo("123456"), false);
  assert.equal(pareceRespaldo("12345678"), false);
});
