import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/api/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../data/auth_repository.dart';
import '../providers/auth_provider.dart';

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _usuario = TextEditingController();
  final _clave = TextEditingController();
  String? _error;
  bool _cargando = false;

  Future<void> _entrar() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      await ref
          .read(authControllerProvider)
          .iniciarSesion(_usuario.text.trim(), _clave.text);
    } on CredencialesInvalidas catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    } finally {
      if (mounted) setState(() => _cargando = false);
    }
  }

  @override
  void dispose() {
    _usuario.dispose();
    _clave.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 360),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset(
                      'assets/Logo.png',
                      height: 110,
                      errorBuilder: (context, error, stack) {
                        debugPrint('Error cargando logo: $error');
                        return const Icon(Icons.error_outline,
                            size: 64, color: Colors.red);
                      },
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'TAXIWAR',
                      style: TextStyle(
                        color: AppColores.amarillo,
                        fontSize: 28,
                        fontWeight: FontWeight.bold,
                        letterSpacing: 4,
                      ),
                    ),
                    const SizedBox(height: 32),
                    TextField(
                      controller: _usuario,
                      keyboardType: TextInputType.phone,
                      decoration: const InputDecoration(
                        labelText: 'Teléfono',
                        prefixIcon: Icon(Icons.phone_outlined),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _clave,
                      obscureText: true,
                      decoration: const InputDecoration(
                        labelText: 'Contraseña',
                        prefixIcon: Icon(Icons.lock_outline),
                      ),
                      onSubmitted: (_) => _entrar(),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(
                        _error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ],
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _cargando ? null : _entrar,
                      child: Text(_cargando ? 'Entrando...' : 'Iniciar sesión'),
                    ),
                    TextButton(
                      onPressed: () => context.go('/registro'),
                      child: const Text('Crear cuenta de pasajero'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}