import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../auth/sesion.dart';
import 'api_endpoints.dart';
import 'api_exception.dart';

class ApiClient {
  final Dio _dio;

  ApiClient(String? Function() leerToken)
      : _dio = Dio(BaseOptions(
          baseUrl: ApiEndpoints.baseUrl,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 15),
          contentType: 'application/json',
        )) {
    // Agrega el token de la sesión a cada petición
    _dio.interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
      final token = leerToken();
      if (token != null) options.headers['Authorization'] = 'Bearer $token';
      handler.next(options);
    }));
  }

  Future<dynamic> get(String ruta, {Map<String, dynamic>? query}) =>
      _enviar(() => _dio.get(ruta, queryParameters: query));

  Future<dynamic> post(String ruta, {Object? body}) =>
      _enviar(() => _dio.post(ruta, data: body));

  Future<dynamic> patch(String ruta, {Object? body}) =>
      _enviar(() => _dio.patch(ruta, data: body));

  Future<dynamic> put(String ruta, {Object? body}) =>
      _enviar(() => _dio.put(ruta, data: body));

  Future<dynamic> delete(String ruta) => _enviar(() => _dio.delete(ruta));

  // Tu API responde errores como {"mensaje": "..."}
  Future<dynamic> _enviar(Future<Response<dynamic>> Function() llamada) async {
    try {
      final r = await llamada();
      return r.data;
    } on DioException catch (e) {
      final data = e.response?.data;
      final mensaje = (data is Map && data['mensaje'] != null)
          ? data['mensaje'].toString()
          : (e.response == null
              ? 'No se pudo conectar con el servidor'
              : 'Error ${e.response!.statusCode}');
      throw ApiException(mensaje, codigo: e.response?.statusCode);
    }
  }
}

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(() => ref.read(sesionProvider)?.token),
);