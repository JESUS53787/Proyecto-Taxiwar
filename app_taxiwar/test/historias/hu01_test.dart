import 'package:flutter_test/flutter_test.dart';
import 'package:app_taxiwar/core/auth/sesion.dart';
import 'package:app_taxiwar/features/auth/data/auth_repository.dart';

void main() {
  late AuthRepository repo;
  setUp(() => repo = AuthRepositoryFake());

  test('credenciales correctas dan acceso con el rol del usuario', () async {
    final sesion = await repo.login('operador1', '1234');
    expect(sesion.rol, Rol.operador);
  });

  test('credenciales incorrectas se rechazan sin decir cuál dato falló',
      () async {
    expect(
      () => repo.login('operador1', 'clave-mala'),
      throwsA(isA<CredencialesInvalidas>()),
    );
    expect(
      () => repo.login('no-existe', '1234'),
      throwsA(isA<CredencialesInvalidas>()),
    );
  });

  test('un pasajero nuevo se registra con rol de pasajero', () async {
    final sesion = await repo.registrarPasajero(
      nombre: 'Ana',
      telefono: '70000000',
      clave: 'abc123',
    );
    expect(sesion.rol, Rol.pasajero);
  });
}