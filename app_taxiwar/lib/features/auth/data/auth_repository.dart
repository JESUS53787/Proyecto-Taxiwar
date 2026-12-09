import 'dart:convert';
import '../../../core/api/api_client.dart';
import '../../../core/api/api_endpoints.dart';
import '../../../core/api/api_exception.dart';
import '../../../core/auth/sesion.dart';

class CredencialesInvalidas implements Exception {
  final String mensaje = 'Teléfono o contraseña incorrectos';
}

abstract class AuthRepository {
  Future<Sesion> login(String usuario, String clave);
  Future<Sesion> registrarPasajero({
    required String nombre,
    required String telefono,
    required String clave,
  });
}

// ---------- Versión real: usa la API ----------
class AuthRepositoryApi implements AuthRepository {
  final ApiClient _api;
  AuthRepositoryApi(this._api);

  @override
  Future<Sesion> login(String usuario, String clave) async {
    dynamic r;
    try {
      r = await _api.post(ApiEndpoints.login,
          body: {'telefono': usuario, 'clave': clave});
    } on ApiException catch (e) {
      if (e.codigo == 401) throw CredencialesInvalidas();
      rethrow;
    }

    final token = (r as Map)['token'] as String;
    final nombre = (r['usuario'] is Map ? r['usuario']['nombre'] : null) ??
        r['nombre'] ??
        usuario;
    return Sesion(token: token, nombre: nombre.toString(), rol: _rolDelToken(token));
  }

  @override
  Future<Sesion> registrarPasajero({
    required String nombre,
    required String telefono,
    required String clave,
  }) async {
    await _api.post(ApiEndpoints.registro,
        body: {'nombre': nombre, 'telefono': telefono, 'clave': clave});
    // El registro no devuelve token: se inicia sesión con los mismos datos
    return login(telefono, clave);
  }

  // El rol viaja dentro del token (el servidor lo firma con "rol")
  Rol _rolDelToken(String token) {
    final partes = token.split('.');
    final payload = jsonDecode(
        utf8.decode(base64Url.decode(base64Url.normalize(partes[1])))) as Map;
    switch (payload['rol']) {
      case 'pasajero':
        return Rol.pasajero;
      case 'conductor':
        return Rol.conductor;
      case 'operador':
        return Rol.operador;
      case 'directiva':
        return Rol.directivo; // el servidor dice "directiva", tu app "directivo"
    }
    throw const ApiException('Rol desconocido en la sesión');
  }
}

// ---------- Versión falsa (para pruebas sin servidor) ----------
class _UsuarioFalso {
  final String clave;
  final Rol rol;
  const _UsuarioFalso(this.clave, this.rol);
}

class AuthRepositoryFake implements AuthRepository {
  final Map<String, _UsuarioFalso> _usuarios = {
    'pasajero1': const _UsuarioFalso('1234', Rol.pasajero),
    'conductor1': const _UsuarioFalso('1234', Rol.conductor),
    'operador1': const _UsuarioFalso('1234', Rol.operador),
    'directivo1': const _UsuarioFalso('1234', Rol.directivo),
  };

  @override
  Future<Sesion> login(String usuario, String clave) async {
    final u = _usuarios[usuario];
    if (u == null || u.clave != clave) throw CredencialesInvalidas();
    return Sesion(token: 'token-falso', nombre: usuario, rol: u.rol);
  }

  @override
  Future<Sesion> registrarPasajero({
    required String nombre,
    required String telefono,
    required String clave,
  }) async {
    _usuarios[telefono] = _UsuarioFalso(clave, Rol.pasajero);
    return Sesion(token: 'token-falso', nombre: nombre, rol: Rol.pasajero);
  }
}