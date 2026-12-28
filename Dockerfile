# Same base as the police_crimes notebook image, without Spark/Java:
# the whole dataset is ~50k rows, so pandas is enough.
FROM quay.io/jupyter/base-notebook:python-3.13

COPY ./config/requirements.txt /tmp/requirements.txt
COPY ./config/themes.jupyterlab-settings /home/jovyan/.jupyter/lab/user-settings/@jupyterlab/apputils-extension/themes.jupyterlab-settings

RUN pip install --no-cache-dir -r /tmp/requirements.txt

# In its own layer, so adding map packages doesn't download everything above again.
RUN pip install --no-cache-dir shapely pyproj
RUN pip install --no-cache-dir pyogrio

# COPY above creates .jupyter/lab as root, which stops JupyterLab from saving its layout.
USER root
RUN chown -R ${NB_UID}:${NB_GID} /home/jovyan/.jupyter
USER ${NB_UID}
