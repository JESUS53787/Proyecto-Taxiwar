import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/api/api_client.dart';
import '../../../core/auth/sesion.dart';
import '../data/auth_repository.dart';

// Para volver a los usuarios falsos: AuthRepositoryFake()
final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepositoryApi(ref.watch(apiClientProvider)),
);

class AuthController {
  final Ref ref;
  AuthController(this.ref);

  Future<void> iniciarSesion(String usuario, String clave) async {
    final sesion =
        await ref.read(authRepositoryProvider).login(usuario, clave);
    ref.read(sesionProvider.notifier).iniciar(sesion);
  }

  Future<void> registrarPasajero({
    required String nombre,
    required String telefono,
    required String clave,
  }) async {
    final sesion = await ref.read(authRepositoryProvider).registrarPasajero(
          nombre: nombre,
          telefono: telefono,
          clave: clave,
        );
    ref.read(sesionProvider.notifier).iniciar(sesion);
  }
}

final authControllerProvider =
    Provider<AuthController>((ref) => AuthController(ref));