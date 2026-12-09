import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../auth/sesion.dart';

class PantallaInicioRol extends ConsumerWidget {
  final String titulo;
  const PantallaInicioRol({super.key, required this.titulo});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sesion = ref.watch(sesionProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(titulo),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () => ref.read(sesionProvider.notifier).cerrar(),
          ),
        ],
      ),
      body: Center(child: Text('Hola, ${sesion?.nombre ?? ''}')),
    );
  }
}