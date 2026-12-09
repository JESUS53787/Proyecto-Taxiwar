import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../auth/sesion.dart';
import '../widgets/pantalla_inicio_rol.dart';
import '../../features/auth/presentation/login_page.dart';
import '../../features/auth/presentation/registro_pasajero_page.dart';
import 'package:app_taxiwar/features/pasajero/solicitud/presentation/inicio_pasajero_page.dart';

String rutaInicio(Rol rol) => '/${rol.name}';

final routerProvider = Provider<GoRouter>((ref) {
  final sesion = ref.watch(sesionProvider);

  return GoRouter(
    initialLocation: '/login',
    redirect: (context, state) {
      final ruta = state.matchedLocation;
      if (sesion == null) {
        return (ruta == '/login' || ruta == '/registro') ? null : '/login';
      }

      final inicio = rutaInicio(sesion.rol);
      if (ruta == '/login' || ruta == '/registro') return inicio;
      if (!ruta.startsWith(inicio)) return inicio;
      return null;
    },
    routes: [
      GoRoute(path: '/login', builder: (_, __) => const LoginPage()),
      GoRoute(
        path: '/registro',
        builder: (_, __) => const RegistroPasajeroPage(),
      ),
      GoRoute(
        path: '/pasajero',
        builder: (_, __) => const InicioPasajeroPage(),
      ),
      GoRoute(
        path: '/conductor',
        builder: (_, __) => const PantallaInicioRol(titulo: 'Conductor'),
      ),
      GoRoute(
        path: '/operador',
        builder: (_, __) => const PantallaInicioRol(titulo: 'Central'),
      ),
      GoRoute(
        path: '/directivo',
        builder: (_, __) => const PantallaInicioRol(titulo: 'Directiva'),
      ),
    ],
  );
});